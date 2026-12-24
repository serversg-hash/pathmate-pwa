import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { applyOtp, otpCooldownLeftMs, json, err } from '@/lib/auth';
import { sendOtpEmail } from '@/lib/mailer';
import { rateLimit, parseBody, badJson, isEmail, normEmail, serverError } from '@/lib/api';
export const runtime = 'nodejs';
export async function POST(req) {
  const rl = rateLimit(req, 'auth-resend-otp', 5, 10 * 60 * 1000);
  if (rl) return rl;
  try {
    const body = await parseBody(req);
    if (!body) return badJson();
    const email = normEmail(body.email);
    if (!isEmail(email)) return err('Sahi email likhein');
    await connectDb();
    const user = await User.findOne({ email });
    // Generic jawab: ye na batao ke account hai ya nahi.
    // Verified account ko signup OTP dobara nahi bhejte (sirf reset flow mein).
    const purpose = user && user.otpPurpose === 'reset' ? 'reset' : 'signup';
    if (user && (purpose === 'reset' || !user.verified)) {
      // Cooldown par bhi generic jawab: 429 sirf mojooda account par
      // aata tha, jis se account ka pata chal jata (enumeration leak).
      // Code pehle hi bheja ja chuka hai, user wohi istemal kare.
      if (otpCooldownLeftMs(user) > 0) {
        return json({ ok: true, message: 'Agar account mojood hai to OTP dobara bhej diya gaya hai' });
      }
      const code = applyOtp(user, purpose);
      await user.save();
      try {
        await sendOtpEmail(user.email, code, purpose);
      } catch (e) {
        user.otpLastSentAt = null;
        await user.save().catch(() => {});
        console.error('[pathmate-resend] OTP email fail:', e && e.message);
        // Generic jawab hi rakho (enumeration leak band, forgot jaisa).
      }
    }
    return json({ ok: true, message: 'Agar account mojood hai to OTP dobara bhej diya gaya hai' });
  } catch (e) {
    return serverError(e, 'Resend fail');
  }
}
