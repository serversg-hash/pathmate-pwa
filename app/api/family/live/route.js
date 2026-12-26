import { connectDb } from '@/lib/db';
import { ShareSession, FamilyCircle, RelayPacket } from '@/lib/models';
import { json, err } from '@/lib/auth';
import { rateLimit, isCode, normCode, serverError } from '@/lib/api';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/family/live?code=XXXXXX — PUBLIC, sirf 6-harf code chahiye
// (ShareSession code ya FamilyCircle code, dono chalte hain).
// Jawab latest location se: { ok, lat, lng, battery, ts, source, sos, hop }
//   ts     : epoch ms (location ka waqt; relay par minute precision)
//   source : "relay" (doosre phone se packet aaya) | "online" (seedha phone)
//   hop    : relay hops 0..3, online par null
//   battery: 0..100, -1 = maloom nahi
// Code sahi ho magar location abhi na aayi ho to ok:true ke saath nulls.

function fromSessionLoc(loc) {
  if (!loc || typeof loc.lat !== 'number' || typeof loc.lng !== 'number') return null;
  return {
    lat: loc.lat,
    lng: loc.lng,
    battery: typeof loc.battery === 'number' ? loc.battery : -1,
    ts: loc.updatedAt ? new Date(loc.updatedAt).getTime() : null,
    source: loc.source === 'relay' ? 'relay' : 'online',
    sos: !!loc.sos,
    hop: loc.source === 'relay' ? loc.hop ?? 0 : null,
  };
}

// Decrypt hua aakhri relay packet — circle packet multi-member ho to
// location kisi ek session par nahi lagti, magar packet mein mehfooz hai;
// live jawab wahan se bhi aa sakta hai.
async function latestRelayLoc(code) {
  const p = await RelayPacket.findOne({
    decrypted: true,
    lat: { $ne: null },
    $or: [{ shareCode: code }, { circleCode: code }],
  })
    .sort({ packetTs: -1, receivedAt: -1 })
    .lean();
  if (!p) return null;
  return {
    lat: p.lat,
    lng: p.lng,
    battery: typeof p.battery === 'number' ? p.battery : -1,
    ts: p.packetTs ? new Date(p.packetTs).getTime() : new Date(p.receivedAt).getTime(),
    source: 'relay',
    sos: !!p.sos,
    hop: p.hop ?? 0,
  };
}

export async function GET(req) {
  const rl = rateLimit(req, 'family-live-get', 240, 60 * 1000);
  if (rl) return rl;
  try {
    const code = normCode(new URL(req.url).searchParams.get('code'));
    if (!code) return err('code lazmi hai');
    if (!isCode(code)) return err('Family code ghalat hai');
    await connectDb();
    const now = new Date();

    const views = [];
    const session = await ShareSession.findOne({ code }).lean();
    if (session) {
      if (!session.active) return err('Ye live link band hai ya code ghalat hai', 404);
      if (new Date(session.expiresAt) < now) return err('Ye live link expire ho gaya hai', 410);
      const view = fromSessionLoc(session.lastLocation);
      if (view) views.push(view);
    } else {
      const circle = await FamilyCircle.findOne({ code }).lean();
      if (!circle || !circle.active) return err('Ye Family Circle band hai ya code ghalat hai', 404);
      if (new Date(circle.expiresAt) < now) return err('Ye Family Circle expire ho gaya hai', 410);
      // Members ki sessions mein se sab se taza location.
      const shareCodes = (circle.members || []).map((m) => m.shareCode).filter(Boolean);
      const ownerIds = (circle.members || []).map((m) => m.user).filter(Boolean);
      const sessions = await ShareSession.find({
        active: true,
        expiresAt: { $gt: now },
        $or: [{ code: { $in: shareCodes } }, { owner: { $in: ownerIds } }],
      }).lean();
      for (const s of sessions) {
        const view = fromSessionLoc(s.lastLocation);
        if (view) views.push(view);
      }
    }

    const relay = await latestRelayLoc(code);
    if (relay) views.push(relay);

    // Sab se taza ts wali location jeet-ti hai — der se aaya purana relay
    // packet taza online location ko nahi dabata, aur ulta bhi.
    views.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const best = views[0] || null;
    if (!best) {
      return json({ ok: true, lat: null, lng: null, battery: -1, ts: null, source: null, sos: false, hop: null });
    }
    return json({ ok: true, ...best });
  } catch (e) {
    return serverError(e);
  }
}
