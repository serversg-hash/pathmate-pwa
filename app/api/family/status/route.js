import { connectDb } from '@/lib/db';
import { ShareSession, Journey } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { rateLimit, serverError } from '@/lib/api';
import { cleanupInBackground } from '@/lib/cleanup';
export const runtime = 'nodejs';
// Apni family tracking ka status (share sessions + active journey)
export async function GET(req) {
  const rl = rateLimit(req, 'family-status', 240, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    await connectDb();
    cleanupInBackground();
    const sessions = await ShareSession.find({
      owner: user._id,
      active: true,
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: -1 })
      .lean();
    const journey = await Journey.findOne({ owner: user._id, status: { $in: ['active', 'sos'] } })
      .sort({ createdAt: -1 })
      .lean();
    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
    return json({
      ok: true,
      trusted: user.trustedNumber || '',
      sessions: sessions.map((s) => ({
        code: s.code,
        publicUrl: origin + '/live/' + s.code,
        expiresAt: s.expiresAt,
        location: s.lastLocation || null,
      })),
      journey: journey
        ? {
            id: String(journey._id),
            status: journey.status,
            destination: journey.destination,
            etaMinutes: journey.etaMinutes,
            remainingMeters: journey.remainingMeters,
            shareCode: journey.shareCode,
          }
        : null,
    });
  } catch (e) {
    return serverError(e);
  }
}
