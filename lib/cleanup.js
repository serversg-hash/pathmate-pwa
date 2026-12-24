import { connectDb } from './db';
import { ShareSession, FamilyCircle } from './models';

// Expiry cleanup — koi cron nahi hai, is liye kuch routes isay
// throttled (ghante mein ek dafa per instance) background mein chalate hain:
//  1. Expire ho chuki active sessions/circles band (active:false)
//  2. 7 din se purani expired records delete (DB saaf, purani location nahi rehti)
let lastRun = 0;
export async function cleanupExpired(force = false) {
  const now = Date.now();
  if (!force && now - lastRun < 60 * 60 * 1000) return;
  lastRun = now;
  await connectDb();
  const cutoff = new Date(now - 7 * 24 * 3600 * 1000);
  await Promise.all([
    ShareSession.updateMany({ active: true, expiresAt: { $lt: new Date(now) } }, { active: false }),
    FamilyCircle.updateMany({ active: true, expiresAt: { $lt: new Date(now) } }, { active: false }),
    ShareSession.deleteMany({ expiresAt: { $lt: cutoff } }),
    FamilyCircle.deleteMany({ expiresAt: { $lt: cutoff } }),
  ]);
}
// Fire-and-forget: jawab slow na ho, ghalti sirf log ho.
export function cleanupInBackground() {
  cleanupExpired().catch((e) => console.error('[pathmate-cleanup]', e && e.message));
}
