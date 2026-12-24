import bcrypt from 'bcryptjs';
import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { checkOtp, clearOtp, json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, isEmail, normEmail, serverError } from '@/lib/api';
export const runtime = 'nodejs';
export async function POST(req) {
  const rl = rateLimit(req, 'auth-reset', 10, 5 * 60 * 1000);
  if (rl) return rl;
  try {
    const body = await parseBody(req);
    if (!body) return badJson();
    const email = normEmail(body.email);
    const code = String(body.code || '').trim();
    const newPassword = String(body.newPassword || '');
    if (!isEmail(email)) return err('Sahi email likhein');
    if (!/^\d{6}$/.test(code)) return err('6-digit code likhein');
    if (newPassword.length < 6) return err('Naya password kam az kam 6 characters ka ho');
    if (newPassword.length > 128) return err('Password bohat lamba hai');
    await connectDb();
    const user = await User.findOne({ email });
    if (!user) return err('Code ghalat hai ya expire ho gaya — dobara bhejein');
    const check = checkOtp(user, code, 'reset');
    if (!check.ok) {
      await user.save();
      if (check.status === 429) return err(check.error, 429);
      return err('Code ghalat hai ya expire ho gaya — dobara bhejein');
    }
    user.passwordHash = await bcrypt.hash(newPassword, 10);
    clearOtp(user);
    await user.save();
    return json({ ok: true, message: 'Password reset ho gaya' });
  } catch (e) {
    return serverError(e, 'Reset fail');
  }
}
