import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { connectDb } from './db';
import { User } from './models';

export function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET env set nahi hai');
  return jwt.sign({ sub: String(user._id), email: user.email }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '5d', // Android jaisa 5-day session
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
export async function requireUser(req) {
  const header = req.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    await connectDb();
    const user = await User.findById(payload.sub);
    return user || null;
  } catch {
    return null;
  }
}

export function makeOtp() {
  const code = String(crypto.randomInt(100000, 1000000));
  const hash = crypto.createHash('sha256').update(code).digest('hex');
  return { code, hash, expiresAt: new Date(Date.now() + 10 * 60 * 1000) };
}

export function otpMatches(code, hash) {
  if (!code || !hash) return false;
  const h = crypto.createHash('sha256').update(String(code).trim()).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(h), Buffer.from(hash));
}

export function json(data, status = 200) {
  return Response.json(data, { status });
}
export function err(message, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}
