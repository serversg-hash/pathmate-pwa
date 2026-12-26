import { connectDb } from '@/lib/db';
import { FamilyCircle } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { genCircleCode, addMember, getBoard } from '@/lib/familyBoard';
import { rateLimit, parseBody, badJson, isCode, normCode, clampNum, cleanText, serverError } from '@/lib/api';
import { cleanupInBackground } from '@/lib/cleanup';
import { canonicalCodeHash } from '@/lib/relay';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// PUBLIC board read — bina login, sirf circle code: /api/family/board?code=XXXXXX
export async function GET(req) {
  const rl = rateLimit(req, 'board-get', 240, 60 * 1000);
  if (rl) return rl;
  try {
    cleanupInBackground();
    const code = new URL(req.url).searchParams.get('code') || '';
    const { status, body } = await getBoard(code);
    return json(body, status);
  } catch (e) {
    return serverError(e);
  }
}

// Family Circle banao (login lazmi). Banane wala khud pehla member.
// Body: { name?, hours?, code?, shareCode? } — code/shareCode optional,
// app apna dikhne wala code bhej sakta hai taake mismatch na ho.
export async function POST(req) {
  const rl = rateLimit(req, 'board-post', 30, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Family Circle banane ke liye login lazmi hai', 401);
    const body = await parseBody(req);
    if (!body) return badJson();
    const hours = clampNum(body.hours ?? 24, 1, 24 * 7, 24);
    const name = cleanText(body.name, 60) || 'Family Circle';
    await connectDb();
    cleanupInBackground();
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000);
    const wanted = normCode(body.code);
    let circle = null;
    if (isCode(wanted)) {
      const existing = await FamilyCircle.findOne({ code: wanted });
      if (existing && String(existing.owner) === String(user._id)) {
        existing.active = true;
        existing.expiresAt = expiresAt;
        existing.name = name;
        existing.relayCodeHash = canonicalCodeHash(existing.code);
        await existing.save();
        circle = existing;
      } else if (!existing) {
        circle = await FamilyCircle.create({ code: wanted, name, owner: user._id, expiresAt, relayCodeHash: canonicalCodeHash(wanted) });
      }
    }
    if (!circle) {
      let code = genCircleCode();
      while (await FamilyCircle.findOne({ code })) code = genCircleCode();
      circle = await FamilyCircle.create({ code, name, owner: user._id, expiresAt, relayCodeHash: canonicalCodeHash(code) });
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
  } catch (e) {
    return serverError(e, 'Family Circle nahi bana');
  }
}

// Apna circle band karo (sirf owner)
export async function DELETE(req) {
  const rl = rateLimit(req, 'board-delete', 30, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    const body = await parseBody(req);
    if (!body) return badJson();
    const code = normCode(body.code);
    if (!isCode(code)) return err('Circle code ghalat hai');
    await connectDb();
    const r = await FamilyCircle.updateOne({ code, owner: user._id }, { active: false });
    return json({ ok: true, deactivated: r.matchedCount > 0 });
  } catch (e) {
    return serverError(e);
  }
}
