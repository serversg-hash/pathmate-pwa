import { json, err } from '@/lib/auth';
import { getBoard } from '@/lib/familyBoard';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// PUBLIC board read (alias) — /api/family/board/XXXXXX, bina login.
export async function GET(req, { params }) {
  try {
    const { status, body } = await getBoard(params.code);
    return json(body, status);
  } catch (e) {
    return err(e.message || 'Server error', 500);
  }
}
