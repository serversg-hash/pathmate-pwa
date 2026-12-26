import crypto from 'crypto';
import { connectDb } from '@/lib/db';
import { ShareSession } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, isCode, normCode, clampNum, serverError } from '@/lib/api';
import { cleanupInBackground } from '@/lib/cleanup';
import { canonicalCodeHash } from '@/lib/relay';
export const runtime = 'nodejs';
const CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function genCode() {
  let c = '';
  for (let i = 0; i < 6; i++) c += CHARS[crypto.randomInt(CHARS.length)];
  return c;
}
// Share session banao — code + public link. Viewer ko app/login ki zaroorat nahi.
export async function POST(req) {
  const rl = rateLimit(req, 'family-share', 30, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Share karne ke liye login lazmi hai', 401);
    const body = await parseBody(req);
    if (!body) return badJson();
    const hours = clampNum(body.hours ?? 24, 1, 24 * 7, 24);
    await connectDb();
    cleanupInBackground();
    // Client apna family code bhej sakta hai — screen par dikhne wala code
    // hi public link ka code bane (ek source of truth, mismatch na ho).
    const wanted = normCode(body.code);
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000);
    let session = null;
    if (isCode(wanted)) {
      const existing = await ShareSession.findOne({ code: wanted });
      if (existing && String(existing.owner) === String(user._id)) {
        existing.active = true;
        existing.expiresAt = expiresAt;
        existing.ownerName = user.name;
        existing.relayCodeHash = canonicalCodeHash(existing.code);
        await existing.save();
        session = existing;
      } else if (!existing) {
        session = await ShareSession.create({ code: wanted, owner: user._id, ownerName: user.name, expiresAt, relayCodeHash: canonicalCodeHash(wanted) });
      }
      // Code kisi aur ka hai to neeche naya code banta hai; client screen
      // par wohi naya code sync kar deta hai.
    }
    if (!session) {
      let code = genCode();
      while (await ShareSession.findOne({ code })) code = genCode();
      session = await ShareSession.create({ code, owner: user._id, ownerName: user.name, expiresAt, relayCodeHash: canonicalCodeHash(code) });
    }
    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
    return json(
      { ok: true, code: session.code, publicUrl: origin + '/live/' + session.code, expiresAt: session.expiresAt },
      201
    );
  } catch (e) {
    return serverError(e, 'Share session nahi bana');
  }
}
// Apni share session band karo
export async function DELETE(req) {
  const rl = rateLimit(req, 'family-share-delete', 30, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    const body = await parseBody(req);
    if (!body) return badJson();
    const code = normCode(body.code);
    if (!isCode(code)) return err('Share code ghalat hai');
    await connectDb();
    const r = await ShareSession.updateOne({ code, owner: user._id }, { active: false });
    return json({ ok: true, deactivated: r.matchedCount > 0 });
  } catch (e) {
    return serverError(e);
  }
}
