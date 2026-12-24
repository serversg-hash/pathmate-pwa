import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { signToken, publicUser, json, err } from '@/lib/auth';
import { rateLimit, parseBody, badJson, isEmail, normEmail, serverError } from '@/lib/api';
export const runtime = 'nodejs';
// Account na ho tab bhi bcrypt compare chalao taake jawab ke waqt se
// pata na chale ke email registered hai ya nahi.
let dummyHashPromise = null;
function dummyHash() {
  if (!dummyHashPromise) dummyHashPromise = bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);
  return dummyHashPromise;
}
export async function POST(req) {
  const rl = rateLimit(req, 'auth-login', 10, 5 * 60 * 1000);
  if (rl) return rl;
  try {
    const body = await parseBody(req);
    if (!body) return badJson();
    const email = normEmail(body.email);
    const password = String(body.password || '');
    if (!email || !password) return err('Email aur password lazmi hain');
    if (!isEmail(email)) return err('Sahi email likhein');
    // Signup/reset par max 128 hai, is se lamba password kabhi sahi
    // nahi ho sakta — bcrypt ko bohat lambi input dene se bacho.
    if (password.length > 128) return err('Email ya password ghalat hai', 401);
    await connectDb();
    const user = await User.findOne({ email });
    const hash = user ? user.passwordHash : await dummyHash();
    const match = await bcrypt.compare(password, hash);
    if (!user || !match) return err('Email ya password ghalat hai', 401);
    if (!user.verified) return err('Email verify nahi hai — OTP se verify karein', 403);
    return json({ ok: true, token: signToken(user), user: publicUser(user) });
  } catch (e) {
    return serverError(e, 'Login fail');
  }
}
