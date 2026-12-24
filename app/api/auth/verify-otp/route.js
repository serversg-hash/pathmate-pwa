import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { checkOtp, clearOtp, signToken, publicUser, json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, isEmail, normEmail, serverError } from '@/lib/api';
export const runtime = 'nodejs';
export async function POST(req) {
  const rl = rateLimit(req, 'auth-verify-otp', 10, 5 * 60 * 1000);
  if (rl) return rl;
  try {
    const body = await parseBody(req);
    if (!body) return badJson();
    const email = normEmail(body.email);
    const code = String(body.code || '').trim();
    if (!isEmail(email)) return err('Sahi email likhein');
    if (!/^\d{6}$/.test(code)) return err('6-digit code likhein');
    await connectDb();
    const user = await User.findOne({ email });
    if (!user) return err('Code ghalat hai ya expire ho gaya — dobara bhejein');
    const check = checkOtp(user, code, 'signup');
    if (!check.ok) {
      await user.save(); // attempts ginna persist karo
      // Wrong/expired/nonexistent ka jawab ek jaisa rakho taake
      // account ya pending-OTP ka pata na chale; lockout (429) waisa hi.
      if (check.status === 429) return err(check.error, 429);
      return err('Code ghalat hai ya expire ho gaya — dobara bhejein');
    }
    user.verified = true;
    clearOtp(user);
    await user.save();
    return json({ ok: true, token: signToken(user), user: publicUser(user) });
  } catch (e) {
    return serverError(e, 'Verify fail');
  }
}
