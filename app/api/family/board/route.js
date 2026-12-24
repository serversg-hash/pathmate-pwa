import { connectDb } from '@/lib/db';
import { FamilyCircle } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { genCircleCode, addMember, getBoard } from '@/lib/familyBoard';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// PUBLIC board read — bina login, sirf circle code: /api/family/board?code=XXXXXX
export async function GET(req) {
  try {
    const code = new URL(req.url).searchParams.get('code') || '';
    const { status, body } = await getBoard(code);
    return json(body, status);
  } catch (e) {
    return err(e.message || 'Server error', 500);
  }
}

// Family Circle banao (login lazmi). Banane wala khud pehla member.
// Body: { name?, hours?, code?, shareCode? } — code/shareCode optional,
// app apna dikhne wala code bhej sakta hai taake mismatch na ho.
export async function POST(req) {
  const user = await requireUser(req);
  if (!user) return err('Family Circle banane ke liye login lazmi hai', 401);
  const body = await req.json().catch(() => ({}));
  const hours = Math.min(Math.max(Number(body.hours || 24), 1), 24 * 7);
  const name = String(body.name || 'Family Circle').slice(0, 60);
  await connectDb();
  const expiresAt = new Date(Date.now() + hours * 3600 * 1000);
  const wanted = String(body.code || '').toUpperCase();
  let circle = null;
  if (/^[A-Z0-9]{6}$/.test(wanted)) {
    const existing = await FamilyCircle.findOne({ code: wanted });
    if (existing && String(existing.owner) === String(user._id)) {
      existing.active = true;
      existing.expiresAt = expiresAt;
      existing.name = name;
      await existing.save();
      circle = existing;
    } else if (!existing) {
      circle = await FamilyCircle.create({ code: wanted, name, owner: user._id, expiresAt });
    }
  }
  if (!circle) {
    let code = genCircleCode();
    while (await FamilyCircle.findOne({ code })) code = genCircleCode();
    circle = await FamilyCircle.create({ code, name, owner: user._id, expiresAt });
  }
  const shareCode = await addMember(circle, user, body.shareCode);
  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  return json(
    {
      ok: true,
      code: circle.code,
      name: circle.name,
      publicUrl: origin + '/circle/' + circle.code,
      shareCode,
      expiresAt: circle.expiresAt,
      members: circle.members.map((m) => ({ name: m.name, shareCode: m.shareCode })),
    },
    201
  );
}

// Apna circle band karo (sirf owner)
export async function DELETE(req) {
  const user = await requireUser(req);
  if (!user) return err('Login lazmi hai', 401);
  const { code } = await req.json().catch(() => ({}));
  await connectDb();
  await FamilyCircle.updateOne(
    { code: String(code || '').toUpperCase(), owner: user._id },
    { active: false }
  );
  return json({ ok: true });
}
