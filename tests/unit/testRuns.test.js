import { describe, it, expect, vi } from 'vitest';
import { totalsOf, e2eResults, unitResults, compareRuns, dueReason, expiredRuns } from '../../src/lib/testRuns';

const { guard } = vi.hoisted(() => ({ guard: vi.fn() }));
vi.mock('@/lib/superadminGuard', () => ({ requireSuperadmin: guard }));

const r = (case_id, status) => ({ case_id, status });
const cases = [{ id: 'A', area: 'x', title: 'a', exp: 'ok' }, { id: 'B', area: 'x', title: 'b', exp: 'ok' }];

describe('test run history', () => {
  it('counts a case nobody ran as not run, never as passed', () => {
    const results = e2eResults(cases, { A: { status: 'pass' } });
    expect(results.map(x => x.status)).toEqual(['pass', 'todo']);
    expect(totalsOf(results)).toMatchObject({ total: 2, pass: 1, todo: 1 });
    expect(() => e2eResults(cases, { A: { status: 'passed' } })).toThrow('Unknown status');
  });
  it('keeps duplicate unit test names apart and shows a file that cannot run', () => {
    const results = unitResults({ testResults: [
      { name: '/r/a.test.js', assertionResults: [{ fullName: 't', status: 'passed' }, { fullName: 't', status: 'failed', failureMessages: ['boom'] }] },
      { name: '/r/b.test.js', status: 'failed', message: 'syntax', assertionResults: [] },
    ] }, '/r');
    expect(results.map(x => [x.case_id, x.status])).toEqual([['a.test.js › t', 'pass'], ['a.test.js › t #2', 'fail'], ['b.test.js', 'fail']]);
  });
  it('still sees a regression with a blocked run in between', () => {
    const changes = compareRuns([r('A', 'fail'), r('B', 'pass'), r('C', 'pass')], [[r('A', 'blocked'), r('B', 'todo'), r('D', 'pass')], [r('A', 'pass'), r('B', 'fail')]]);
    expect(changes.broke.map(x => x.case_id)).toEqual(['A']);
    expect(changes.fixed.map(x => x.case_id)).toEqual(['B']);
    expect(changes.added.map(x => x.case_id)).toEqual(['C']);
    expect(changes.gone.map(x => x.case_id)).toEqual(['D']);
  });
  it('is due when never run, a month old or the code changed', () => {
    const now = new Date('2026-12-28T12:00:00Z').getTime();
    expect(dueReason(undefined)).toBe('never run');
    expect(dueReason({ run_at: '2026-11-01' }, { now })).toContain('days ago');
    expect(dueReason({ run_at: '2026-12-27', commit_sha: 'abc' }, { now, commit: 'def123' })).toContain('code changed');
    expect(dueReason({ run_at: '2026-12-27', commit_sha: 'abc' }, { now, commit: 'abc123' })).toBeNull();
  });
  it('removes runs after six months but keeps the newest of each kind', () => {
    const runs = [{ id: 1, kind: 'e2e', run_at: '2026-01-01' }, { id: 2, kind: 'e2e', run_at: '2026-02-01' }, { id: 3, kind: 'unit', run_at: '2026-12-01' }, { id: 4, kind: 'unit', run_at: '2026-01-01' }];
    expect(expiredRuns(runs, new Date('2026-12-28'))).toEqual([1, 4]);
  });
});

describe('who may read it', () => {
  it('refuses everyone but the superadmin on all three routes', async () => {
    guard.mockResolvedValue({ response: Response.json({}, { status: 403 }) });
    const routes = await Promise.all([
      import('../../src/app/api/superadmin/tests/route.js'),
      import('../../src/app/api/superadmin/tests/[id]/route.js'),
      import('../../src/app/api/superadmin/tests/case/route.js'),
    ]);
    for (const route of routes) expect((await route.GET(new Request('http://x'), { params: {} })).status).toBe(403);
  });
});
