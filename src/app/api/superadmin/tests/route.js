import { requireSuperadmin } from '@/lib/superadminGuard';
import { dueReason } from '@/lib/testRuns';

const KINDS = ['e2e', 'unit'];

// GET - the recorded test runs, newest first, and which kind is due. Runs are written by scripts/record-test-run.mjs.
export async function GET() {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  const { data, error } = await admin.from('test_runs').select('*').not('completed_at', 'is', null).order('run_at', { ascending: false }).limit(500);
  if (error) {
    console.error('superadmin/tests:', error.message);
    return Response.json({ error: 'Could not load the test runs.' }, { status: 500 });
  }
  const commit = process.env.VERCEL_GIT_COMMIT_SHA;
  const due = KINDS.map(kind => ({ kind, reason: dueReason(data.find(r => r.kind === kind), { commit }) }));
  return Response.json({ runs: data, due: due.filter(d => d.reason) });
}
