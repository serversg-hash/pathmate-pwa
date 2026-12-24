import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { applyOtp, otpCooldownLeftMs, json, err } from '@/lib/auth';
import { sendOtpEmail } from '@/lib/mailer';
import { rateLimit, parseBody, badJson, isEmail, normEmail, serverError } from '@/lib/api';
export const runtime = 'nodejs';
export async function POST(req) {
  const rl = rateLimit(req, 'auth-forgot', 5, 10 * 60 * 1000);
  if (rl) return rl;
  try {
    const body = await parseBody(req);
    if (!body) return badJson();
    const email = normEmail(body.email);
    if (!isEmail(email)) return err('Sahi email likhein');
    await connectDb();
    const user = await User.findOne({ email });
    // Generic jawab hamesha: email registered hai ya nahi, ye leak nahi karte.
    if (user && otpCooldownLeftMs(user) <= 0) {
      const code = applyOtp(user, 'reset');
      await user.save();
      try {
        await sendOtpEmail(user.email, code, 'reset');
      } catch (e) {
        user.otpLastSentAt = null;
        await user.save().catch(() => {});
        console.error('[pathmate-forgot] OTP email fail:', e && e.message);
        // Jawab phir bhi generic: 503 sirf registered email par aata
        // tha, jis se account ka pata chal jata (enumeration leak).
      }
    }
    return json({ ok: true, message: 'Agar is email se account hai to reset code bhej diya gaya hai' });
  } catch (e) {
    return serverError(e, 'Forgot fail');
  }
}
