import { connectDb } from '@/lib/db';
import { ShareSession, Journey } from '@/lib/models';
import { json, err } from '@/lib/auth';
import { rateLimit, isCode, normCode, serverError } from '@/lib/api';
import { cleanupInBackground } from '@/lib/cleanup';
import { latestRelayView } from '@/lib/familyBoard';
import { sourceLabel } from '@/lib/relay';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// PUBLIC live data — bina login. Journey status (active/reached/sos) bhi saath.
export async function GET(req, { params }) {
  const rl = rateLimit(req, 'live-get', 240, 60 * 1000);
  if (rl) return rl;
  try {
    const code = normCode(params.code);
    if (!isCode(code)) return err('Live code ghalat hai');
    await connectDb();
    cleanupInBackground();
    const s = await ShareSession.findOne({ code }).lean();
    if (!s || !s.active) return err('Ye live link band hai ya code ghalat hai', 404);
    if (new Date(s.expiresAt) < new Date()) return err('Ye live link expire ho gaya hai', 410);
    const j = await Journey.findOne({ shareCode: code }).sort({ createdAt: -1 }).lean();
    const loc = s.lastLocation || null;
    return json({
      ok: true,
      code: s.code,
      name: s.ownerName,
      expiresAt: s.expiresAt,
      location: loc,
      // Location ka source (direct/relay) label ke saath, aur aakhri relay
      // packet — decrypt na hua ho to opaque payload samait taake family
      // phone khud decode kar sake.
      source: loc && typeof loc.lat === 'number' ? loc.source || 'direct' : null,
      sourceLabel:
        loc && typeof loc.lat === 'number' ? sourceLabel(loc.source || 'direct', loc.hop) : null,
      relay: await latestRelayView(code, null),
      journey: j
        ? {
            status: j.status,
            destination: j.destination,
            etaMinutes: j.etaMinutes,
            remainingMeters: j.remainingMeters,
            reachedAt: j.reachedAt,
            sosAt: j.sosAt,
          }
        : null,
      serverTime: new Date().toISOString(),
    });
  } catch (e) {
    return serverError(e);
  }
}
