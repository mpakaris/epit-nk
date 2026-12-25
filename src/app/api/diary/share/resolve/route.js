import { resolveDiaryShare } from '@/lib/diaryShare';

// GET /api/diary/share/resolve?token=X — public, no auth required
export async function GET(request) {
  const token = new URL(request.url).searchParams.get('token');
  const { data, error, status } = await resolveDiaryShare(token, request);
  return error ? Response.json({ error }, { status }) : Response.json(data);
}
