import { connectDb } from '@/lib/db';
import { FamilyCircle } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { addMember } from '@/lib/familyBoard';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Family Circle join karo (login lazmi) — Body: { code, shareCode? }
// Member ki location uski share session se board par aati hai; shareCode
// na bhejo to uski maujooda active session (ya nayi) khud lag jati hai.
export async function POST(req) {
  const user = await requireUser(req);
  if (!user) return err('Circle join karne ke liye login lazmi hai', 401);
  const body = await req.json().catch(() => ({}));
  const code = String(body.code || '').toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return err('Circle code ghalat hai');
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
}
