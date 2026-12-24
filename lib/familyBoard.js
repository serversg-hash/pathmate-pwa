import crypto from 'crypto';
import { connectDb } from './db';
import { FamilyCircle, ShareSession, Journey } from './models';

// Family Circle Live Board — shared logic.
// Location hamesha member ki ShareSession se aati hai, taake Android/PWA
// jo /api/family/location par push karte hain wohi board par dikhe.

const CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function genCircleCode() {
  let c = '';
  for (let i = 0; i < 6; i++) c += CHARS[crypto.randomInt(CHARS.length)];
  return c;
}

// Member ke liye share session pakka karo: diya gaya code (agar usi ka ho),
// warna uski sab se taza active session, warna nayi bana do.
export async function ensureMemberShare(user, wantedCode, expiresAt) {
  const wanted = String(wantedCode || '').trim().toUpperCase();
  if (/^[A-Z0-9]{6}$/.test(wanted)) {
    const s = await ShareSession.findOne({ code: wanted, owner: user._id });
    if (s) {
      if (!s.active || s.expiresAt < new Date()) {
        s.active = true;
        s.expiresAt = expiresAt;
        s.ownerName = user.name;
        await s.save();
      }
      return s.code;
    }
  }
  const existing = await ShareSession.findOne({
    owner: user._id,
    active: true,
    expiresAt: { $gt: new Date() },
  }).sort({ updatedAt: -1 });
  if (existing) return existing.code;
  let code = genCircleCode();
  while (await ShareSession.findOne({ code })) code = genCircleCode();
  await ShareSession.create({ code, owner: user._id, ownerName: user.name, expiresAt });
  return code;
}

export async function addMember(circle, user, shareCode) {
  const code = await ensureMemberShare(user, shareCode, circle.expiresAt);
  const idx = circle.members.findIndex((m) => String(m.user) === String(user._id));
  if (idx >= 0) {
    circle.members[idx].name = user.name;
    circle.members[idx].shareCode = code;
  } else {
    circle.members.push({ user: user._id, name: user.name, shareCode: code, joinedAt: new Date() });
  }
  await circle.save();
  return code;
}

// Public board data — bina login, sirf circle code.
// Har member: uski sab se taza location wali active session chuni jati hai
// (app jis code par bhi push kare, board par wohi dikhega).
export async function getBoard(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return { status: 400, body: { ok: false, error: 'Circle code ghalat hai' } };
  await connectDb();
  const circle = await FamilyCircle.findOne({ code }).lean();
  if (!circle || !circle.active) return { status: 404, body: { ok: false, error: 'Ye Family Circle band hai ya code ghalat hai' } };
  if (new Date(circle.expiresAt) < new Date()) return { status: 410, body: { ok: false, error: 'Ye Family Circle expire ho gaya hai' } };

  const now = new Date();
  const members = [];
  for (const m of circle.members || []) {
    const sessions = await ShareSession.find({
      owner: m.user,
      active: true,
      expiresAt: { $gt: now },
    }).lean();
    const withLoc = sessions
      .filter((s) => s.lastLocation && typeof s.lastLocation.lat === 'number')
      .sort((a, b) => new Date(b.lastLocation.updatedAt || 0) - new Date(a.lastLocation.updatedAt || 0));
    const session = withLoc[0] || sessions.find((s) => s.code === m.shareCode) || sessions[0] || null;
    let journey = null;
    if (session) {
      const j = await Journey.findOne({ shareCode: session.code }).sort({ createdAt: -1 }).lean();
      if (j) {
        journey = {
          status: j.status,
          destination: j.destination,
          etaMinutes: j.etaMinutes,
          remainingMeters: j.remainingMeters,
          reachedAt: j.reachedAt,
          sosAt: j.sosAt,
        };
      }
    }
    const loc = session ? session.lastLocation || null : null;
    const updatedAt = loc && loc.updatedAt ? new Date(loc.updatedAt) : null;
    members.push({
      name: m.name,
      shareCode: session ? session.code : m.shareCode || '',
      location: loc && typeof loc.lat === 'number' ? loc : null,
      journey,
      staleSeconds: updatedAt ? Math.max(0, Math.round((now - updatedAt) / 1000)) : null,
    });
  }

  return {
    status: 200,
    body: {
      ok: true,
      code: circle.code,
      name: circle.name,
      expiresAt: circle.expiresAt,
      members,
      serverTime: now.toISOString(),
    },
  };
}
