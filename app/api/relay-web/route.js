import { connectDb } from '@/lib/db';
import { ShareSession, FamilyCircle, User } from '@/lib/models';
import { json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, isCode, normCode, isLat, isLng, clampNum, serverError } from '@/lib/api';
import { codeHashHex } from '@/lib/soundCodec';
import { sendWebRelayEmail } from '@/lib/mailer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/relay-web — bina app walay browser relay (/relay page) se
// location family tak. Do raastay:
//   source 'web-sound': page ne mic se Sound Beacon decode kiya. Packet mein
//     asal family code nahi hota, sirf 3-byte FNV hash (6 hex) hota hai —
//     is liye body.code mein wohi hash aata hai aur server active sessions
//     ke code se hash match karke family dhoondta hai.
//   source 'qr': sender ke QR link (/relay?d=...) se asal 6-harf code aata hai.
// Body: { code, lat, lng, battery?, sos?, source: 'web-sound'|'qr', ts? }
// ts (optional, QR mein ho to): location ka asal waqt (ms) — purana QR
//   nayi location ko nahi dabata.
// Koi login nahi (relay karne wala ajnabi ho sakta hai) — hifazat rate
// limit + code/hash match + email throttle + dedupe se hai.
// NOTE: ye /api/relay (band/encrypted packet wala) se alag endpoint hai;
// woh wala flow is se nahi chheda gaya.

const EMAIL_THROTTLE_MS = 15 * 60 * 1000; // normal: max 1 email / 15 min / family
const DEDUPE_MS = 60 * 1000; // qareebi waqt + qareebi jagah = wohi packet dobara
const DEDUPE_METERS = 25;
const HASH_SCAN_LIMIT = 5000; // hash lookup scan ki had (active records)

// Per-code global cap (IP rate limit ke upar): ek family code par ghante
// mein had se zyada relay posts aayein to roko — spam se email/location
// dono bachte hain. In-memory hai (serverless instance tak), DB throttle
// asal hifazat hai.
const codeBuckets = global.__pathmateRelayWebBuckets || (global.__pathmateRelayWebBuckets = new Map());
function codeRateLimited(key) {
  const now = Date.now();
  let b = codeBuckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + 60 * 60 * 1000 };
    codeBuckets.set(key, b);
  }
  b.count += 1;
  if (codeBuckets.size > 5000) {
    for (const [k, v] of codeBuckets) if (v.resetAt <= now) codeBuckets.delete(k);
  }
  return b.count > 60;
}

function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

// Hash se record dhoondo: active + expire na hue records ke code ka FNV
// hash mila kar. 3-byte hash mein takrao (collision) mumkin hai — ek se
// zyada match ho to sab se taza update wala chuna jata hai (had note ki
// gayi hai; asal code sirf QR walay raastay par aata hai).
async function findByHash(Model, hash, now) {
  const rows = await Model.find({ active: true, expiresAt: { $gt: now } })
    .sort({ updatedAt: -1 })
    .limit(HASH_SCAN_LIMIT);
  const matches = rows.filter((r) => codeHashHex(r.code) === hash);
  return matches[0] || null;
}

export async function POST(req) {
  const rl = rateLimit(req, 'relay-web', 30, 60 * 1000);
  if (rl) return rl;
  try {
    const body = await parseBody(req);
    if (!body) return badJson();

    const source = body.source;
    if (source !== 'web-sound' && source !== 'qr') {
      return err("source 'web-sound' ya 'qr' lazmi hai");
    }
    if (!isLat(body.lat) || !isLng(body.lng)) return err('lat/lng sahi range mein lazmi hain');
    if (body.lat === 0 && body.lng === 0) return err('Location khaali (0,0) hai — GPS check karein');
    const lat = body.lat;
    const lng = body.lng;
    const sos = body.sos === true;
    const battery = body.battery == null ? null : clampNum(body.battery, 0, 100, null);

    // code: QR par asal 6-harf code, sound par 6-hex hash. codeHash field
    // alag se diya jaye to wohi hash mana jata hai.
    const rawCode = normCode(body.code);
    const rawHash = normCode(body.codeHash);
    const isHash = (v) => /^[0-9A-F]{6}$/.test(v);
    let plainCode = '';
    let hash = '';
    if (isHash(rawHash)) hash = rawHash;
    if (source === 'web-sound') {
      if (!hash && isHash(rawCode)) hash = rawCode;
      else if (isCode(rawCode)) plainCode = rawCode;
    } else {
      if (isCode(rawCode)) plainCode = rawCode;
      if (!hash && isHash(rawCode)) hash = rawCode;
    }
    if (!plainCode && !hash) return err('Family code / code hash ghalat hai');
    if (codeRateLimited(plainCode || hash)) {
      return err('Is code par bohat zyada relay requests aa rahi hain — thodi der baad try karein', 429);
    }

    // ts sirf QR ke liye maani rakhta hai; mustaqbil ka ts ignore karo.
    let packetTs = null;
    if (typeof body.ts === 'number' && Number.isFinite(body.ts) && body.ts > 0) {
      if (body.ts <= Date.now() + 5 * 60 * 1000) packetTs = new Date(body.ts);
    }

    await connectDb();
    const now = new Date();
    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;

    // Lookup tartib: sound = hash pehle, QR = asal code pehle.
    let session = null;
    let circle = null;
    const byPlainSession = async () =>
      plainCode ? ShareSession.findOne({ code: plainCode, active: true }) : null;
    const byPlainCircle = async () =>
      plainCode ? FamilyCircle.findOne({ code: plainCode, active: true }) : null;
    const byHashSession = async () => (hash ? findByHash(ShareSession, hash, now) : null);
    const byHashCircle = async () => (hash ? findByHash(FamilyCircle, hash, now) : null);
    if (source === 'web-sound') {
      session = (await byHashSession()) || (await byPlainSession());
      if (!session) circle = (await byHashCircle()) || (await byPlainCircle());
    } else {
      session = (await byPlainSession()) || (await byHashSession());
      if (!session) circle = (await byPlainCircle()) || (await byHashCircle());
    }

    if (!session && !circle) {
      return err('Ye family code nahi mila ya band/expire ho gaya hai — code dobara check karein', 404);
    }
    const record = session || circle;
    if (new Date(record.expiresAt) < now) {
      return err('Ye family code expire ho gaya hai', 410);
    }

    // ---- Dedupe: qareebi waqt + qareebi jagah par wohi location dobara
    // aaye (sound repeats, QR dobara scan) to na location dobara, na email.
    // SOS hamesha aage barhta hai agar pichli location SOS nahi thi.
    const prev = session ? session.lastLocation : null;
    const prevAt = prev && prev.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
    const nearPrev =
      prev && typeof prev.lat === 'number' && distanceMeters(prev.lat, prev.lng, lat, lng) <= DEDUPE_METERS;
    if (session && nearPrev && now.getTime() - prevAt < DEDUPE_MS && !(sos && !prev.sos)) {
      return json({ ok: true, deduped: true, email: 'deduped', source, sos, liveUrl: origin + '/live/' + session.code });
    }
    // Purana QR (ts pichli location se pehle ka) nayi location na dabaye.
    if (session && packetTs && prevAt && packetTs.getTime() < prevAt && !sos) {
      return json({ ok: true, deduped: true, stale: true, email: 'deduped', source, sos, liveUrl: origin + '/live/' + session.code });
    }

    // ---- Location update (session ho to). Circle code par sender kaun sa
    // member hai ye packet nahi batata, is liye kisi member ki location
    // ghalat naam par nahi lagayi jati — sirf email + circle link jata hai.
    let locationApplied = false;
    if (session) {
      session.lastLocation = {
        lat,
        lng,
        battery: battery == null ? (prev && typeof prev.battery === 'number' ? prev.battery : -1) : battery,
        etaMinutes: prev ? prev.etaMinutes ?? null : null,
        mode: (prev && prev.mode) || 'walk',
        destination: (prev && prev.destination) || '',
        updatedAt: now,
        source, // 'web-sound' | 'qr' — live page label dikhata hai
        sos,
        hop: null,
      };
      locationApplied = true;
    }

    // ---- Email throttle: SOS foran, normal max 1/15min/family.
    // Throttle fields session/circle par shared hain (relayLastEmailAt),
    // taake /api/relay aur web relay mil kar bhi spam na karein.
    const lastEmailAt = record.relayLastEmailAt ? new Date(record.relayLastEmailAt).getTime() : 0;
    const sinceEmail = now.getTime() - lastEmailAt;
    const emailedNear =
      typeof record.relayLastEmailedLat === 'number' &&
      distanceMeters(record.relayLastEmailedLat, record.relayLastEmailedLng, lat, lng) <= DEDUPE_METERS;
    let emailStatus;
    if (!sos && sinceEmail < EMAIL_THROTTLE_MS) emailStatus = 'throttled';
    else if (sos && sinceEmail < DEDUPE_MS && emailedNear) emailStatus = 'deduped';
    else emailStatus = 'send';

    if (emailStatus === 'send') {
      // Pehle throttle claim karo (race mein do email na jayein), phir bhejo.
      record.relayLastEmailAt = now;
      record.relayLastEmailedLat = lat;
      record.relayLastEmailedLng = lng;
    }
    await record.save();

    const liveUrl = session ? origin + '/live/' + session.code : origin + '/circle/' + circle.code;
    const name = session ? session.ownerName : circle.name;

    if (emailStatus === 'send') {
      // Recipients: session owner; circle ho to owner + tamam members.
      const userIds = new Set();
      if (record.owner) userIds.add(String(record.owner));
      if (circle) for (const m of circle.members || []) if (m.user) userIds.add(String(m.user));
      const users = userIds.size
        ? await User.find({ _id: { $in: [...userIds].slice(0, 10) } }).select('email').lean()
        : [];
      const emails = [...new Set(users.map((u) => u.email).filter(Boolean))];
      if (!emails.length) {
        emailStatus = 'no-email';
      } else {
        try {
          await Promise.all(
            emails.map((to) =>
              sendWebRelayEmail(to, { name, lat, lng, battery, sos, source, liveUrl })
            )
          );
          emailStatus = 'sent';
        } catch (e) {
          // Email fail ho to bhi location live link par lag chuki hai —
          // relay karne walay ko saaf batao, jhooti kamyabi nahi.
          console.error('[relay-web] email fail:', e && e.message ? e.message : e);
          emailStatus = 'failed';
        }
      }
    }

    return json({
      ok: true,
      deduped: false,
      locationApplied,
      email: emailStatus,
      source,
      sos,
      name,
      liveUrl,
    });
  } catch (e) {
    return serverError(e, 'Relay fail ho gaya — thodi der baad dobara try karein');
  }
}
