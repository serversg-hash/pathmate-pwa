import { json } from '@/lib/auth';
import { getBoard } from '@/lib/familyBoard';
import { rateLimit, serverError } from '@/lib/api';
import { cleanupInBackground } from '@/lib/cleanup';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// PUBLIC board read (alias) — /api/family/board/XXXXXX, bina login.
export async function GET(req, { params }) {
  const rl = rateLimit(req, 'board-get', 240, 60 * 1000);
  if (rl) return rl;
  try {
    cleanupInBackground();
    const { status, body } = await getBoard(params.code);
    return json(body, status);
  } catch (e) {
    return serverError(e);
  }
}
