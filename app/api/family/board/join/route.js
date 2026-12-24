import { connectDb } from '@/lib/db';
import { FamilyCircle } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { addMember } from '@/lib/familyBoard';
import { rateLimit, parseBody, badJson, isCode, normCode, serverError } from '@/lib/api';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Family Circle join karo (login lazmi) — Body: { code, shareCode? }
// Member ki location uski share session se board par aati hai; shareCode
// na bhejo to uski maujooda active session (ya nayi) khud lag jati hai.
export async function POST(req) {
  const rl = rateLimit(req, 'board-join', 30, 60 * 1000);
  if (rl) return rl;
  try {
    const user = await requireUser(req);
    if (!user) return err('Circle join karne ke liye login lazmi hai', 401);
    const body = await parseBody(req);
    if (!body) return badJson();
    const code = normCode(body.code);
    if (!isCode(code)) return err('Circle code ghalat hai');
    await connectDb();
    const circle = await FamilyCircle.findOne({ code });
    if (!circle || !circle.active) return err('Ye Family Circle band hai ya code ghalat hai', 404);
    if (circle.expiresAt < new Date()) return err('Ye Family Circle expire ho gaya hai', 410);
    const shareCode = await addMember(circle, user, body.shareCode);
    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
    return json({
      ok: true,
      code: circle.code,
      name: circle.name,
      publicUrl: origin + '/circle/' + circle.code,
      shareCode,
      expiresAt: circle.expiresAt,
      members: circle.members.map((m) => ({ name: m.name, shareCode: m.shareCode })),
    });
  } catch (e) {
    return serverError(e, 'Circle join fail');
  }
}
