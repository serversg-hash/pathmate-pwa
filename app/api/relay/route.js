import { connectDb } from '@/lib/db';
import { ShareSession, FamilyCircle, RelayPacket, User } from '@/lib/models';
import { json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, serverError } from '@/lib/api';
import { sendRelayEmail } from '@/lib/mailer';
import {
  canonicalCodeHash,
  codeMatchesHash,
  decryptRelayPayload,
  parseV2Header,
  normalizeTs,
  isNewLocation,
  RELAY_EMAIL_THROTTLE_MS,
  RELAY_PACKET_TTL_MS,
} from '@/lib/relay';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/relay — relay phone (jis ke paas net hai) kisi aur ka band
// location packet aage pohchata hai. Relay phone ko family code maloom
// nahi, sirf codeHash + encrypted payload hai; is liye jawab mein code,
// live link ya location kabhi wapas nahi jata — sirf status.
// Scheme ka poora contract lib/relay.js ke upar likha hai.
// Body (Android asal): { packetId:"8 hex uppercase", codeHash:"6 hex
// uppercase", payload:"base64 poora 20-byte v2 packet", hop:0..3,
// ts:epoch ms }. Legacy lambe packetId/codeHash bhi qabool hain.

const PACKET_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/; // 8 hex is mein shamil hai
const CODE_HASH_RE = /^(?:[0-9a-f]{6}|[0-9a-f]{32,64})$/; // Android 6 hex ya legacy
const PAYLOAD_RE = /^[A-Za-z0-9+/=_-]+$/;

function validate(body) {
  let packetId = typeof body.packetId === 'string' ? body.packetId.trim() : '';
  if (!PACKET_ID_RE.test(packetId)) return { error: 'packetId ghalat hai (8 hex ya 8-128 chars)' };
  // Android packetId 8 hex uppercase hai — dedupe ke liye normalize karo
  // taake wohi packet lowercase mein aaye to bhi ek hi mana jaye.
  if (/^[0-9a-fA-F]{8}$/.test(packetId)) packetId = packetId.toUpperCase();
  const rawHash = typeof body.codeHash === 'string' ? body.codeHash.trim() : '';
  if (!CODE_HASH_RE.test(rawHash.toLowerCase())) return { error: 'codeHash hex lazmi hai (6 hex ya legacy)' };
  // Android 6 hex uppercase store hota hai, legacy hash lowercase.
  const codeHash = rawHash.length === 6 ? rawHash.toUpperCase() : rawHash.toLowerCase();
  const payload = typeof body.payload === 'string' ? body.payload.trim() : '';
  if (payload.length < 16 || payload.length > 8192 || !PAYLOAD_RE.test(payload)) {
    return { error: 'payload base64 lazmi hai (max 8KB)' };
  }
  let hop = 0;
  if (body.hop != null) {
    hop = Number(body.hop);
    if (!Number.isInteger(hop) || hop < 0 || hop > 20) return { error: 'hop 0-20 lazmi hai' };
  }
  const tsMs = normalizeTs(body.ts);
  return { packetId, codeHash, payload, hop, tsMs };
}

// codeHash se family candidates dhoondo. Android codeHash sirf 24-bit FNV
// hai, is liye collision par ek se zyada active family match kar sakti hai —
// caller har candidate par decrypt try karta hai (check-bits/range/ts
// validate), jo khul jaye wohi asal family hai. ShareSession candidates
// pehle (/live/CODE), phir FamilyCircle. Legacy lambe hash par indexed
// canonical lookup fast path hai; warna tamam codes par hash compute karke
// match (FNV 6 hex ke liye yehi wahid rasta hai).
async function lookupCandidates(codeHash) {
  const now = new Date();
  if (codeHash.length > 6) {
    const byHash = await ShareSession.findOne({ relayCodeHash: codeHash, active: true, expiresAt: { $gt: now } });
    if (byHash) return { candidates: [{ kind: 'share', session: byHash, circle: null, code: byHash.code }], expired: false };
    const circleByHash = await FamilyCircle.findOne({ relayCodeHash: codeHash, active: true, expiresAt: { $gt: now } });
    if (circleByHash) return { candidates: [{ kind: 'circle', session: null, circle: circleByHash, code: circleByHash.code }], expired: false };
  }

  const candidates = [];
  let expired = false;
  const sessions = await ShareSession.find({}).select('code active expiresAt').lean();
  for (const s of sessions) {
    if (!codeMatchesHash(s.code, codeHash)) continue;
    if (s.active && new Date(s.expiresAt) > now) {
      const session = await ShareSession.findById(s._id);
      if (session) candidates.push({ kind: 'share', session, circle: null, code: session.code });
    } else {
      expired = true;
    }
  }
  const circles = await FamilyCircle.find({}).select('code active expiresAt').lean();
  for (const c of circles) {
    if (!codeMatchesHash(c.code, codeHash)) continue;
    if (c.active && new Date(c.expiresAt) > now) {
      const circle = await FamilyCircle.findById(c._id);
      if (circle) candidates.push({ kind: 'circle', session: null, circle, code: circle.code });
    } else {
      expired = true;
    }
  }
  return { candidates, expired };
}

// Circle packet kis member ka hai? Payload name match, warna akela member.
// Na mile to location kisi par nahi lagti — packet + email phir bhi jata hai.
async function sessionForCircle(circle, locName) {
  const members = circle.members || [];
  let member = null;
  if (locName) {
    member = members.find((m) => String(m.name || '').trim().toLowerCase() === locName.trim().toLowerCase());
  }
  if (!member && members.length === 1) member = members[0];
  if (!member || !member.shareCode) return null;
  return ShareSession.findOne({ code: member.shareCode, active: true, expiresAt: { $gt: new Date() } });
}

export async function POST(req) {
  // Relay phone kai families ke packet la sakta hai — limit naram, magar hai.
  const rl = rateLimit(req, 'relay-post', 300, 60 * 1000);
  if (rl) return rl;
  try {
    const body = await parseBody(req);
    if (!body) return badJson();
    const v = validate(body);
    if (v.error) return err(v.error, 400);
    const { packetId, codeHash, payload } = v;
    let hop = v.hop;
    // Android v2 packet ho to header asal hai: body ke packetId/codeHash
    // header se match lazmi hain (dedupe/lookup ki hera-pheri rukti hai),
    // hop header se liya jata hai (0..3).
    const header = parseV2Header(payload);
    if (header) {
      if (header.packetId !== packetId || header.codeHash !== codeHash) {
        return err('packetId/codeHash packet header se match nahi karte', 400);
      }
      hop = header.hop;
    }
    const now = Date.now();
    // Packet ka waqt: payload ke andar wala ts decrypt ke baad tarjeeh pata
    // hai; bahar wala ts us ke baghair. Future ka ts (ghari ghalat) clamp.
    let packetTsMs = v.tsMs && v.tsMs <= now + 5 * 60 * 1000 ? Math.min(v.tsMs, now) : v.tsMs ? now : now;

    await connectDb();

    // Dedupe pehle: wohi packetId dobara aaye (do relay phones se) to
    // 200 deduped — location/email dobara nahi.
    const existing = await RelayPacket.findOne({ packetId }).select('_id decrypted').lean();
    if (existing) return json({ ok: true, deduped: true, decrypted: !!existing.decrypted });

    const { candidates, expired } = await lookupCandidates(codeHash);
    if (!candidates.length) {
      return expired
        ? err('Family link expire ya band ho chuka hai', 410)
        : err('Family code match nahi hua', 404);
    }

    // Har candidate par decrypt try karo — FNV collision par ghalat family
    // ka packet check-bits/range/ts validate mein fail ho jata hai, asal
    // family wala khul jata hai. Koi na khule to: akela candidate ho to
    // packet usi ke naam opaque store (family phone khud decode karega);
    // zyada candidates hon to kisi par nahi lagta (ghalat family par
    // lagane se behtar hai).
    let found = null;
    let decrypted = null;
    for (const candidate of candidates) {
      decrypted = decryptRelayPayload(payload, candidate.code);
      if (decrypted) {
        found = candidate;
        break;
      }
    }
    if (!found) {
      found =
        candidates.length === 1
          ? candidates[0]
          : { kind: 'ambiguous', session: null, circle: null, code: '' };
    }
    const familyCode = found.code;
    const loc = decrypted ? decrypted.location : null;
    if (loc && loc.ts) {
      packetTsMs = loc.ts <= now + 5 * 60 * 1000 ? Math.min(loc.ts, now) : now;
    }

    // Circle packet ka target session (name/akelapan se), share packet ka apna.
    let session = found.session;
    if (found.kind === 'circle' && loc) session = await sessionForCircle(found.circle, loc.name);

    // Packet pehle save — email/location fail ho jaye tab bhi packet mehfooz,
    // aur unique index race mein doosri copy ko deduped bana deta hai.
    let packet;
    try {
      packet = await RelayPacket.create({
        packetId,
        codeHash,
        shareCode: session ? session.code : '',
        circleCode: found.circle ? found.circle.code : '',
        payload,
        hop,
        packetTs: new Date(packetTsMs),
        receivedAt: new Date(now),
        decrypted: !!loc,
        scheme: decrypted ? decrypted.scheme : '',
        lat: loc ? loc.lat : null,
        lng: loc ? loc.lng : null,
        battery: loc ? loc.battery : -1,
        sos: loc ? loc.sos : false,
        expiresAt: new Date(now + RELAY_PACKET_TTL_MS),
      });
    } catch (e) {
      if (e && e.code === 11000) return json({ ok: true, deduped: true, decrypted: !!loc });
      throw e;
    }

    // Aindah indexed lookup ke liye canonical hash backfill (best-effort).
    const backfill = { relayCodeHash: canonicalCodeHash(familyCode) };
    if (found.session) ShareSession.updateOne({ _id: found.session._id }, backfill).catch(() => {});
    if (found.circle) FamilyCircle.updateOne({ _id: found.circle._id }, backfill).catch(() => {});

    if (!loc) {
      // Scheme nahi khula: packet opaque hai, family live endpoint se
      // family phone khud decode karega. Location/email server nahi kar sakta.
      return json({ ok: true, deduped: false, decrypted: false, opaque: true, applied: false, email: 'none' });
    }

    // Location update — sirf agar packet maujooda location se purana na ho
    // (der se aaya relay packet taza direct location ko nahi dabata).
    let applied = false;
    if (session) {
      const prev = session.lastLocation || {};
      const prevMs = prev.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
      if (typeof prev.lat !== 'number' || packetTsMs >= prevMs) {
        session.lastLocation = {
          lat: loc.lat,
          lng: loc.lng,
          battery: loc.battery,
          etaMinutes: prev.etaMinutes ?? null,
          mode: loc.mode || prev.mode || 'walk',
          destination: loc.destination || prev.destination || '',
          updatedAt: new Date(packetTsMs),
          source: 'relay',
          sos: !!loc.sos,
          hop,
        };
        await session.save();
        applied = true;
      }
    }

    // Email — family owner ko. SOS foran; normal max 1/15min/family aur
    // sirf nayi location (aakhri emailed jagah se >=25m) par. Throttle
    // claim atomic hai taake ek saath aaye packets do email na bhejein.
    let email = 'none';
    try {
      const ownerId = found.circle ? found.circle.owner : session ? session.owner : null;
      const owner = ownerId ? await User.findById(ownerId).select('email name').lean() : null;
      if (!owner || !owner.email) {
        email = 'no-owner';
      } else if (!loc.sos && !applied) {
        email = 'not-new'; // purana packet, location aage nahi barhi
      } else {
        const throttleDoc = found.circle || session;
        const Model = found.circle ? FamilyCircle : ShareSession;
        const lastEmailed =
          throttleDoc.relayLastEmailedLat != null
            ? { lat: throttleDoc.relayLastEmailedLat, lng: throttleDoc.relayLastEmailedLng }
            : null;
        if (!loc.sos && !isNewLocation(lastEmailed, loc)) {
          email = 'not-new';
        } else {
          const claimFilter = loc.sos
            ? { _id: throttleDoc._id }
            : {
                _id: throttleDoc._id,
                $or: [
                  { relayLastEmailAt: null },
                  { relayLastEmailAt: { $lt: new Date(now - RELAY_EMAIL_THROTTLE_MS) } },
                ],
              };
          const claim = await Model.updateOne(claimFilter, {
            $set: { relayLastEmailAt: new Date(now), relayLastEmailedLat: loc.lat, relayLastEmailedLng: loc.lng },
          });
          if (!claim.matchedCount) {
            email = 'throttled';
          } else {
            const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
            const liveUrl = session
              ? origin + '/live/' + session.code
              : origin + '/circle/' + found.circle.code;
            try {
              await sendRelayEmail(owner.email, {
                name: loc.name || (session ? session.ownerName : '') || owner.name,
                lat: loc.lat,
                lng: loc.lng,
                battery: loc.battery,
                sos: !!loc.sos,
                hop,
                packetTs: packetTsMs,
                liveUrl,
              });
              email = 'sent';
            } catch (mailErr) {
              // Email fail — packet phir bhi save hai. Throttle claim 2 minute
              // peeche kar do taake agla packet dobara koshish kar sake,
              // magar har packet par SMTP ko na mara jaye.
              console.error('[pathmate-relay] email fail:', mailErr && mailErr.message);
              email = 'failed';
              await Model.updateOne(
                { _id: throttleDoc._id },
                { $set: { relayLastEmailAt: new Date(now - RELAY_EMAIL_THROTTLE_MS + 2 * 60 * 1000) } }
              ).catch(() => {});
            }
          }
        }
      }
    } catch (e) {
      console.error('[pathmate-relay] email step fail:', e && e.message);
      email = 'failed';
    }

    await RelayPacket.updateOne({ _id: packet._id }, { $set: { locationApplied: applied, emailStatus: email } }).catch(
      () => {}
    );
    return json({
      ok: true,
      deduped: false,
      decrypted: true,
      scheme: decrypted.scheme,
      applied,
      sos: !!loc.sos,
      email,
    });
  } catch (e) {
    return serverError(e, 'Relay packet save fail');
  }
}
