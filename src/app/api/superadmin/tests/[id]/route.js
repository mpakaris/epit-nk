import { requireSuperadmin } from '@/lib/superadminGuard';
import { fetchAll } from '@/lib/superadminData';
import { compareRuns } from '@/lib/testRuns';

// Far enough back to find the last real result of a case
const EARLIER = 6;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET - one run with its results, and what changed since the run before it (same kind and place).
export async function GET(_request, { params }) {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: 'No such run.' }, { status: 404 });
  try {
    const { data: run, error } = await admin.from('test_runs').select('*').eq('id', id).not('completed_at', 'is', null).maybeSingle();
    if (error) throw new Error(error.message);
    if (!run) return Response.json({ error: 'No such run.' }, { status: 404 });
    const { data: earlier, error: earlierError } = await admin.from('test_runs').select('id, number, run_at')
      .eq('kind', run.kind).eq('environment', run.environment).lt('run_at', run.run_at)
      .not('completed_at', 'is', null).order('run_at', { ascending: false }).limit(EARLIER);
    if (earlierError) throw new Error(earlierError.message);
    const resultsOf = runId => fetchAll(() => admin.from('test_results')
      .select('case_id, area, title, expected, status, note').eq('run_id', runId).order('position'));
    const results = await resultsOf(id);
    const previous = earlier[0] || null;
    const changes = previous ? compareRuns(results, await Promise.all(earlier.map(r => resultsOf(r.id)))) : null;
    return Response.json({ run, results, previous, changes });
  } catch (err) {
    console.error('superadmin/tests/[id]:', err.message);
    return Response.json({ error: 'Could not load the run.' }, { status: 500 });
  }
}
