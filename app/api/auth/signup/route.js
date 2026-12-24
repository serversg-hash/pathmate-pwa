import bcrypt from 'bcryptjs';
import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { applyOtp, json, err } from '@/lib/auth';
import { sendOtpEmail } from '@/lib/mailer';
import { rateLimit, parseBody, badJson, isEmail, normEmail, cleanText, cleanPhone, serverError } from '@/lib/api';
export const runtime = 'nodejs';
export async function POST(req) {
  const rl = rateLimit(req, 'auth-signup', 5, 10 * 60 * 1000);
  if (rl) return rl;
  try {
    const body = await parseBody(req);
    if (!body) return badJson();
    const name = cleanText(body.name, 80);
    const email = normEmail(body.email);
    const password = String(body.password || '');
    if (!name || !email || !password) return err('Name, email aur password lazmi hain');
    if (!isEmail(email)) return err('Sahi email likhein');
    if (password.length < 6) return err('Password kam az kam 6 characters ka ho');
    if (password.length > 128) return err('Password bohat lamba hai');
    await connectDb();
    let user = await User.findOne({ email });
    if (user && user.verified) return err('Is email se account pehle se hai — login karein', 409);
    if (!user) user = new User({ email });
    Object.assign(user, {
      name,
      phone: cleanPhone(body.phone),
      passwordHash: await bcrypt.hash(password, 10),
      verified: false,
    });
    const code = applyOtp(user, 'signup');
    await user.save();
    try {
      await sendOtpEmail(email, code, 'signup');
    } catch (e) {
      // Account ban gaya hai, sirf email nahi gaya — cooldown saaf karo
      // taake user foran resend kar sake, aur saaf 503 do (crash nahi).
      user.otpLastSentAt = null;
      await user.save().catch(() => {});
      console.error('[pathmate-signup] OTP email fail:', e && e.message);
      return err('OTP email nahi bheja ja saka — thodi der baad resend karein', 503);
    }
    return json({ ok: true, message: 'OTP email par bhej diya hai', email });
  } catch (e) {
    return serverError(e, 'Signup fail ho gaya');
  }
}
