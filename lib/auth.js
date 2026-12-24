import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { connectDb } from './db';
import { User } from './models';

export function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET env set nahi hai');
  return jwt.sign({ sub: String(user._id), email: user.email }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '5d', // Android jaisa 5-day session
    algorithm: 'HS256',
  });
}

export function publicUser(u) {
  return {
    id: String(u._id),
    name: u.name,
    email: u.email,
    phone: u.phone || '',
    verified: !!u.verified,
    trusted: u.trustedNumber || '',
    transport: u.transport || 'walk',
    version: '1.0.0-pwa',
  };
}

// Authorization: Bearer <jwt>  (Android app bhi yehi header use karegi)
// Har protected route yehi call karta hai; token ghalat/expire/missing
// ya JWT_SECRET set na ho to null (route 401 deta hai, crash nahi hota).
export async function requireUser(req) {
  const header = req.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) return null;
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error('[pathmate-auth] JWT_SECRET env set nahi hai');
    return null;
  }
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (!payload.sub) return null;
    await connectDb();
    const user = await User.findById(payload.sub);
    return user || null;
  } catch {
    return null;
  }
}

// ---------- OTP ----------
// 6-digit code, DB mein sirf SHA-256 hash, 10 minute expiry,
// zyada se zyada 5 ghalat koshishen — phir code khatam, naya mangwana parega.
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 15 * 1000;

export function makeOtp() {
  const code = String(crypto.randomInt(100000, 1000000));
  const hash = crypto.createHash('sha256').update(code).digest('hex');
  return { code, hash, expiresAt: new Date(Date.now() + 10 * 60 * 1000) };
}

export function otpMatches(code, hash) {
  if (!code || !hash) return false;
  const h = crypto.createHash('sha256').update(String(code).trim()).digest('hex');
  const a = Buffer.from(h);
  const b = Buffer.from(String(hash));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Naya OTP user par lagao (attempts reset). Email bhejna caller ka kaam hai;
// email fail ho to otpLastSentAt saaf kar do taake foran retry ho sake.
export function applyOtp(user, purpose) {
  const otp = makeOtp();
  user.otpHash = otp.hash;
  user.otpExpiresAt = otp.expiresAt;
  user.otpPurpose = purpose;
  user.otpAttempts = 0;
  user.otpLastSentAt = new Date();
  return otp.code;
}

export function clearOtp(user) {
  user.otpHash = null;
  user.otpExpiresAt = null;
  user.otpPurpose = null;
  user.otpAttempts = 0;
  // otpLastSentAt jaan-boojh kar nahi saaf karte: warna 5 ghalat
  // koshishon ke baad lockout par resend cooldown bhi khatam ho jata
  // aur attacker foran naya code mangwa kar phir 5 koshishen kar sakta.
}

// OTP check + attempts ginna. Return: { ok:true } ya { error, status }.
// Caller ko user.save() karna hai (attempts persist hon).
export function checkOtp(user, code, purpose) {
  if (
    !user ||
    user.otpPurpose !== purpose ||
    !user.otpHash ||
    !user.otpExpiresAt ||
    user.otpExpiresAt < new Date()
  ) {
    return { error: 'Code expire ho gaya — dobara bhejein', status: 400 };
  }
  if ((user.otpAttempts || 0) >= OTP_MAX_ATTEMPTS) {
    clearOtp(user);
    return { error: 'Bohat zyada ghalat koshishen — naya code mangwayein', status: 429 };
  }
  if (!otpMatches(code, user.otpHash)) {
    user.otpAttempts = (user.otpAttempts || 0) + 1;
    if (user.otpAttempts >= OTP_MAX_ATTEMPTS) {
      clearOtp(user);
      return { error: 'Bohat zyada ghalat koshishen — naya code mangwayein', status: 429 };
    }
    return { error: 'Code ghalat hai', status: 400 };
  }
  return { ok: true };
}

// Resend cooldown: aakhri OTP bheje hue 15s se kam hue hon to ruk jao.
export function otpCooldownLeftMs(user) {
  if (!user || !user.otpLastSentAt) return 0;
  const left = OTP_RESEND_COOLDOWN_MS - (Date.now() - new Date(user.otpLastSentAt).getTime());
  return left > 0 ? left : 0;
}

export function json(data, status = 200, headers) {
  return Response.json(data, { status, headers });
}
export function err(message, status = 400, headers) {
  return Response.json({ ok: false, error: message }, { status, headers });
}
