import { connectDb } from '@/lib/db';
import { Journey, ShareSession } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, isLat, isLng, clampNum, serverError } from '@/lib/api';
export const runtime = 'nodejs';
// Journey progress + live location ek saath (ETA, remaining, battery)
export async function POST(req) {
  const rl = rateLimit(req, 'journey-update', 240, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    const b = await parseBody(req);
    if (!b) return badJson();
    if ((b.lat !== undefined && !isLat(b.lat)) || (b.lng !== undefined && !isLng(b.lng))) {
      return err('lat/lng sahi range mein lazmi hain');
    }
    await connectDb();
    let j = null;
    if (typeof b.journeyId === 'string' && /^[a-f\d]{24}$/i.test(b.journeyId)) {
      j = await Journey.findOne({ _id: b.journeyId, owner: user._id, status: 'active' }).catch(() => null);
    }
    if (!j) j = await Journey.findOne({ owner: user._id, status: 'active' }).sort({ createdAt: -1 });
    if (!j) return err('Active journey nahi mili', 404);
    if (isLat(b.lat)) j.lastLat = b.lat;
    if (isLng(b.lng)) j.lastLng = b.lng;
    if (b.etaMinutes != null) j.etaMinutes = clampNum(b.etaMinutes, 0, 10080, j.etaMinutes);
    if (b.remainingMeters != null) j.remainingMeters = clampNum(b.remainingMeters, 0, 1000000, j.remainingMeters);
    if (b.battery != null) j.battery = clampNum(b.battery, -1, 100, j.battery);
    await j.save();
    if (j.shareCode && isLat(b.lat) && isLng(b.lng)) {
      await ShareSession.updateOne(
        { code: j.shareCode, owner: user._id, active: true },
        {
          'lastLocation.lat': b.lat,
          'lastLocation.lng': b.lng,
          'lastLocation.battery': clampNum(b.battery, -1, 100, -1),
          'lastLocation.etaMinutes': b.etaMinutes == null ? null : clampNum(b.etaMinutes, 0, 10080, null),
          'lastLocation.mode': j.mode,
          'lastLocation.destination': j.destination,
          'lastLocation.updatedAt': new Date(),
        }
      );
    }
    return json({ ok: true, status: j.status, etaMinutes: j.etaMinutes, remainingMeters: j.remainingMeters });
  } catch (e) {
    return serverError(e, 'Journey update fail');
  }
}
