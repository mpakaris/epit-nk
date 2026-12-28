import { requireSuperadmin } from '@/lib/superadminGuard';

// GET - one case across the recorded runs, newest first: when it broke and when it was fixed.
export async function GET(request) {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  const params = new URL(request.url).searchParams;
  const caseId = params.get('case');
  const kind = params.get('kind') === 'unit' ? 'unit' : 'e2e';
  if (!caseId) return Response.json({ error: 'No case.' }, { status: 400 });
  const { data, error } = await admin.from('test_results')
    .select('status, note, run:test_runs!inner(id, number, run_at, commit_sha, kind, environment, completed_at)')
    .eq('case_id', caseId).eq('run.kind', kind).not('run.completed_at', 'is', null).limit(500);
  if (error) {
    console.error('superadmin/tests/case:', error.message);
    return Response.json({ error: 'Could not load the history.' }, { status: 500 });
  }
  return Response.json({ history: data.sort((a, b) => b.run.run_at.localeCompare(a.run.run_at)) });
}
