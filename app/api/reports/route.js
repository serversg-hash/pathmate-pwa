import { connectDb } from '@/lib/db';
import { ReportPin, SEED_PINS } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, isLat, isLng, cleanText, serverError } from '@/lib/api';
export const runtime = 'nodejs';
const TYPES = ['light', 'dark', 'shade', 'sabeel', 'crowd', 'danger'];
export async function GET(req) {
  const rl = rateLimit(req, 'reports-get', 240, 60 * 1000);
  if (rl) return rl;
  try {
    await connectDb();
    let pins = await ReportPin.find({}).sort({ createdAt: -1 }).limit(500).lean();
    if (!pins.length) {
      await ReportPin.insertMany(SEED_PINS);
      pins = await ReportPin.find({}).lean();
    }
    return json({
      ok: true,
      pins: pins.map((p) => ({
        id: String(p._id),
        type: p.type,
        label: p.label,
        lat: p.lat,
        lng: p.lng,
        seed: !!p.seed,
        createdAt: p.createdAt,
      })),
    });
  } catch (e) {
    return serverError(e, 'Pins load fail');
  }
}
export async function POST(req) {
  const rl = rateLimit(req, 'reports-post', 20, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Report ke liye login lazmi hai', 401);
    const body = await parseBody(req);
    if (!body) return badJson();
    const { type, lat, lng } = body;
    if (!TYPES.includes(type)) return err('Report type ghalat hai');
    if (!isLat(lat) || !isLng(lng)) return err('lat/lng sahi range mein lazmi hain');
    const label = cleanText(body.label, 140) || type;
    await connectDb();
    const pin = await ReportPin.create({ type, label, lat, lng, reportedBy: user._id });
    return json(
      { ok: true, pin: { id: String(pin._id), type: pin.type, label: pin.label, lat: pin.lat, lng: pin.lng } },
      201
    );
  } catch (e) {
    return serverError(e, 'Report save fail');
  }
}
