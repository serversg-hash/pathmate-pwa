import { connectDb } from '@/lib/db';
import { Journey, ShareSession } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, isCode, normCode, isLat, isLng, clampNum, cleanText, serverError } from '@/lib/api';
export const runtime = 'nodejs';
// SOS — journey SOS status mein, public live link par laal warning ke liye data.
// SOS kabhi validation par nahi rukta: ghalat coords ignore, status phir bhi record.
export async function POST(req) {
  const rl = rateLimit(req, 'journey-sos', 60, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    const b = await parseBody(req);
    if (!b) return badJson();
    await connectDb();
    let j = await Journey.findOne({ owner: user._id, status: { $in: ['active', 'sos'] } }).sort({ createdAt: -1 });
    if (!j) {
      j = await Journey.create({
        owner: user._id,
        shareCode: isCode(b.shareCode) ? normCode(b.shareCode) : '',
        destination: cleanText(b.destination, 200),
      });
    }
    j.status = 'sos';
    j.sosAt = new Date();
    if (isLat(b.lat)) j.lastLat = b.lat;
    if (isLng(b.lng)) j.lastLng = b.lng;
    if (b.battery != null) j.battery = clampNum(b.battery, -1, 100, j.battery);
    await j.save();
    if (j.shareCode && isLat(b.lat) && isLng(b.lng)) {
      await ShareSession.updateOne(
        { code: j.shareCode, owner: user._id, active: true },
        {
          'lastLocation.lat': b.lat,
          'lastLocation.lng': b.lng,
          'lastLocation.battery': clampNum(b.battery, -1, 100, -1),
          'lastLocation.updatedAt': new Date(),
        }
      );
    }
    return json({
      ok: true,
      status: 'sos',
      sosAt: j.sosAt,
      trusted: user.trustedNumber || '',
      message: 'SOS record ho gaya — public live link par warning dikhegi',
    });
  } catch (e) {
    return serverError(e, 'SOS record fail');
  }
}
