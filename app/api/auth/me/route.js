import { requireUser, publicUser, json, err } from '@/lib/auth';
import { rateLimit, serverError } from '@/lib/api';
export const runtime = 'nodejs';
export async function GET(req) {
  const rl = rateLimit(req, 'auth-me', 240, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    return json({ ok: true, user: publicUser(user) });
  } catch (e) {
    return serverError(e);
  }
}
