import { requireUser, publicUser, json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, cleanText, cleanPhone, serverError } from '@/lib/api';
export const runtime = 'nodejs';
export async function GET(req) {
  const rl = rateLimit(req, 'profile-get', 240, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    return json({ ok: true, user: publicUser(user) });
  } catch (e) {
    return serverError(e);
  }
}
export async function PATCH(req) {
  const rl = rateLimit(req, 'profile-patch', 30, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    const body = await parseBody(req);
    if (!body) return badJson();
    // Sirf ye fields update hoti hain — email/password/verified yahan se nahi badalte.
    if (body.name !== undefined) {
      const name = cleanText(body.name, 80);
      if (!name) return err('Name khaali nahi ho sakta');
      user.name = name;
    }
    if (body.phone !== undefined) user.phone = cleanPhone(body.phone);
    if (body.trusted !== undefined) user.trustedNumber = cleanPhone(body.trusted);
    if (body.trustedNumber !== undefined) user.trustedNumber = cleanPhone(body.trustedNumber);
    if (body.transport !== undefined) {
      const t = cleanText(body.transport, 30);
      if (t) user.transport = t;
    }
    await user.save();
    return json({ ok: true, user: publicUser(user) });
  } catch (e) {
    return serverError(e, 'Profile update fail');
  }
}
