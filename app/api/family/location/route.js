import { connectDb } from '@/lib/db';
import { ShareSession } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, isCode, normCode, isLat, isLng, clampNum, cleanText, serverError } from '@/lib/api';
import { latestRelayView } from '@/lib/familyBoard';
import { sourceLabel } from '@/lib/relay';
export const runtime = 'nodejs';
// Location update — app/PWA se, login lazmi (owner hi update kar sakta hai)
export async function POST(req) {
  const rl = rateLimit(req, 'family-location-post', 240, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    const body = await parseBody(req);
    if (!body) return badJson();
    const code = normCode(body.code);
    if (!isCode(code)) return err('Share code ghalat hai');
    if (!isLat(body.lat) || !isLng(body.lng)) return err('lat/lng sahi range mein lazmi hain');
    await connectDb();
    const session = await ShareSession.findOne({ code, owner: user._id, active: true });
    if (!session) return err('Share code nahi mila ya band hai', 404);
    if (session.expiresAt < new Date()) return err('Share code expire ho gaya', 410);
    session.lastLocation = {
      lat: body.lat,
      lng: body.lng,
      battery: clampNum(body.battery, -1, 100, -1),
      etaMinutes: body.etaMinutes == null ? null : clampNum(body.etaMinutes, 0, 10080, null),
      mode: cleanText(body.mode, 30) || 'walk',
      destination: cleanText(body.destination, 200),
      updatedAt: new Date(),
      source: 'direct',
      sos: false,
      hop: null,
    };
    await session.save();
    return json({ ok: true, updatedAt: session.lastLocation.updatedAt });
  } catch (e) {
    return serverError(e, 'Location update fail');
  }
}
// PUBLIC read — koi login nahi, sirf code chahiye
export async function GET(req) {
  const rl = rateLimit(req, 'family-location-get', 240, 60 * 1000);
  if (rl) return rl;
  try {
    const code = normCode(new URL(req.url).searchParams.get('code'));
    if (!code) return err('code lazmi hai');
    if (!isCode(code)) return err('Share code ghalat hai');
    await connectDb();
    const s = await ShareSession.findOne({ code }).lean();
    if (!s || !s.active) return err('Ye live link band hai ya code ghalat hai', 404);
    if (new Date(s.expiresAt) < new Date()) return err('Ye live link expire ho gaya hai', 410);
    const loc = s.lastLocation || null;
    return json({
      ok: true,
      code: s.code,
      name: s.ownerName,
      expiresAt: s.expiresAt,
      location: loc,
      source: loc && typeof loc.lat === 'number' ? loc.source || 'direct' : null,
      sourceLabel:
        loc && typeof loc.lat === 'number' ? sourceLabel(loc.source || 'direct', loc.hop) : null,
      relay: await latestRelayView(code, null),
    });
  } catch (e) {
    return serverError(e);
  }
}
