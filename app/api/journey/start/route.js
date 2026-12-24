import { connectDb } from '@/lib/db';
import { Journey } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, isCode, normCode, isLat, isLng, clampNum, cleanText, serverError } from '@/lib/api';
export const runtime = 'nodejs';
// Journey shuru — Android/PWA dono yehi call karte hain.
// Optional fields ghalat hon to ignore/clamp hote hain, journey rukti nahi.
export async function POST(req) {
  const rl = rateLimit(req, 'journey-start', 30, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    const b = await parseBody(req);
    if (!b) return badJson();
    await connectDb();
    await Journey.updateMany({ owner: user._id, status: 'active' }, { status: 'ended' });
    const shareCode = isCode(b.shareCode) ? normCode(b.shareCode) : '';
    const distanceMeters = b.distanceMeters == null ? undefined : clampNum(b.distanceMeters, 0, 1000000, undefined);
    const j = await Journey.create({
      owner: user._id,
      shareCode,
      destination: cleanText(b.destination, 200),
      destLat: isLat(b.destLat) ? b.destLat : undefined,
      destLng: isLng(b.destLng) ? b.destLng : undefined,
      mode: cleanText(b.mode, 30) || 'walk',
      dayNight: cleanText(b.dayNight, 30) || 'night',
      routeType: cleanText(b.routeType, 30) || 'recommended',
      distanceMeters,
      etaMinutes: b.etaMinutes == null ? undefined : clampNum(b.etaMinutes, 0, 10080, undefined),
      remainingMeters: distanceMeters,
      lastLat: isLat(b.lat) ? b.lat : undefined,
      lastLng: isLng(b.lng) ? b.lng : undefined,
      battery: clampNum(b.battery, -1, 100, -1),
    });
    return json({ ok: true, journeyId: String(j._id), status: j.status, startedAt: j.startedAt }, 201);
  } catch (e) {
    return serverError(e, 'Journey start fail');
  }
}
