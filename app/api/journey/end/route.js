import { connectDb } from '@/lib/db';
import { Journey } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
import { serverError } from '@/lib/api';
export const runtime = 'nodejs';
export async function POST(req) {
  try {
    const user = await requireUser(req);
    if (!user) return err('Login lazmi hai', 401);
    await connectDb();
    await Journey.updateMany({ owner: user._id, status: { $in: ['active', 'sos'] } }, { status: 'ended' });
    return json({ ok: true, status: 'ended' });
  } catch (e) {
    return serverError(e, 'Journey end fail');
  }
}
