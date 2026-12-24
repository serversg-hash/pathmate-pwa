// Shared API helpers: rate limiting, validation, safe errors.
// Har route yehi use karta hai taake jawab hamesha ek jaisa JSON ho:
//   success: { ok:true, ... }   error: { ok:false, error:'...' }
import { err } from './auth';

// ---------- Rate limiting (in-memory, per IP, per server instance) ----------
// Serverless par har instance ki apni memory hoti hai, is liye ye exact
// global limit nahi — lekin brute-force / spam ko bohat slow kar deta hai.
// OTP attempts limit (account level, DB mein) is ke upar asal hifazat hai.
const buckets = global.__pathmateRateBuckets || (global.__pathmateRateBuckets = new Map());

export function clientIp(req) {
  // x-real-ip platform (Vercel) khud set karta hai; x-forwarded-for ka
  // pehla hissa kuch proxies par client-supplied ho sakta hai, is liye
  // x-real-ip ko tarjeeh do.
  const real = (req.headers.get('x-real-ip') || '').trim();
  if (real) return real;
  const fwd = req.headers.get('x-forwarded-for') || '';
  return fwd.split(',')[0].trim() || 'unknown';
}

// limit requests per windowMs. Limit cross ho to 429 response, warna null.
export function rateLimit(req, key, limit, windowMs) {
  const now = Date.now();
  const id = key + ':' + clientIp(req);
  let b = buckets.get(id);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(id, b);
  }
  b.count += 1;
  // Purani entries saaf karo taake Map barhta na jaye
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  if (b.count > limit) {
    const retryAfter = Math.max(1, Math.ceil((b.resetAt - now) / 1000));
    return err('Bohat zyada requests — thodi der baad dobara try karein', 429, {
      'Retry-After': String(retryAfter),
    });
  }
  return null;
}

// ---------- Body parsing ----------
// Malformed JSON par 500 ki jagah saaf 400. Body na ho to {}.
export async function parseBody(req) {
  const text = await req.text().catch(() => '');
  if (!text) return {};
  // Bohat bari body (64KB se zyada) reject — hamari koi API itni bari
  // body nahi leti, ye sirf memory/DoS se bachao hai.
  if (text.length > 65536) return null;
  try {
    const data = JSON.parse(text);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}
export const badJson = () => err('JSON body ghalat hai', 400);

// ---------- Validation ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function normEmail(v) {
  return String(v || '').trim().toLowerCase();
}
export function isEmail(v) {
  const e = normEmail(v);
  return e.length <= 254 && EMAIL_RE.test(e);
}
export function isLat(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= -90 && v <= 90;
}
export function isLng(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= -180 && v <= 180;
}
export function isCode(v) {
  return /^[A-Z0-9]{6}$/.test(String(v || '').toUpperCase());
}
export function normCode(v) {
  return String(v || '').trim().toUpperCase();
}
// Stored-XSS se bachao: legacy UI kuch jagah innerHTML use karti hai,
// is liye user text se < > aur control characters nikaal do.
export function cleanText(v, max = 200) {
  return String(v ?? '')
    .replace(/[<>\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
}
export function cleanPhone(v) {
  return String(v ?? '').replace(/[^\d+\-\s()]/g, '').trim().slice(0, 20);
}
// Finite number ko range mein clamp karo; ghalat value par fallback.
export function clampNum(v, min, max, fallback = null) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// ---------- Safe server errors ----------
// Andar ki tafseel (stack, Mongo URI, SMTP) client ko kabhi nahi jati.
// Sirf env-missing jaisi saaf config ghalti 503 mein wazeh batayi jati hai.
export function serverError(e, fallback = 'Server error — thodi der baad dobara try karein') {
  console.error('[pathmate-api]', e && e.message ? e.message : e);
  const msg = String((e && e.message) || '');
  if (/env set nahi|SMTP env|MONGODB_URI|JWT_SECRET/.test(msg)) {
    return err('Server config adhoori hai — admin se rabta karein', 503);
  }
  if (e && e.code === 11000) return err('Ye record pehle se mojood hai', 409);
  if (e && e.name === 'ValidationError') return err('Data ghalat hai — dobara check karein', 400);
  if (e && e.name === 'CastError') return err('Data ghalat hai — dobara check karein', 400);
  return err(fallback, 500);
}
