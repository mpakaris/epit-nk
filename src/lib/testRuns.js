// Test run history: pure rules, shared by the recording script and the superadmin pages.
export const STATUSES = ['fail', 'blocked', 'todo', 'skipped', 'pass'];
export const DUE_DAYS = 30;
export const KEEP_MONTHS = 6;

export function totalsOf(results) {
  const totals = { total: results.length, pass: 0, fail: 0, blocked: 0, skipped: 0, todo: 0 };
  for (const r of results) totals[r.status] += 1;
  return totals;
}

/** The end-to-end case list with each case's result; a case nobody ran is `todo`. */
export function e2eResults(cases, results) {
  const wrong = Object.entries(results).filter(([, r]) => r?.status && !STATUSES.includes(r.status));
  if (wrong.length) throw new Error(`Unknown status: ${wrong.map(([id, r]) => `${id} ${r.status}`).join(', ')}`);
  return cases.map(c => {
    const found = results[c.id];
    return {
      case_id: c.id, area: c.area, title: c.title, expected: c.exp,
      status: found?.status || 'todo',
      note: found?.note ? String(found.note) : null,
    };
  });
}

/** Results from vitest's JSON report. `root` is cut off the file paths. */
export function unitResults(report, root = '') {
  const seen = {};
  const out = [];
  for (const file of report.testResults || []) {
    const name = String(file.name).replace(`${root}/`, '');
    // A file that cannot even load has no tests of its own, only a message
    if (!file.assertionResults?.length && file.status === 'failed') {
      out.push({ case_id: name, area: name, title: 'The file does not run', expected: null, status: 'fail', note: String(file.message || '').slice(0, 2000) });
    }
    for (const t of file.assertionResults || []) {
      const id = `${name} › ${t.fullName}`;
      seen[id] = (seen[id] || 0) + 1;
      out.push({
        case_id: seen[id] > 1 ? `${id} #${seen[id]}` : id,
        area: name,
        title: t.fullName,
        expected: null,
        status: t.status === 'passed' ? 'pass' : t.status === 'failed' ? 'fail' : 'skipped',
        note: t.failureMessages?.length ? t.failureMessages.join('\n').slice(0, 2000) : null,
      });
    }
  }
  return out;
}

/**
 * What changed, against the last time each case really passed or failed (`earlier` runs, newest
 * first): a blocked or skipped run in between must not hide a regression.
 */
export function compareRuns(current, earlier) {
  const verdict = new Map();
  for (const results of earlier) {
    for (const r of results) {
      if ((r.status === 'pass' || r.status === 'fail') && !verdict.has(r.case_id)) verdict.set(r.case_id, r.status);
    }
  }
  const previous = earlier[0] || [];
  const known = new Set(previous.map(r => r.case_id));
  const now = new Set(current.map(r => r.case_id));
  return {
    broke: current.filter(r => r.status === 'fail' && verdict.get(r.case_id) === 'pass'),
    fixed: current.filter(r => r.status === 'pass' && verdict.get(r.case_id) === 'fail'),
    added: current.filter(r => !known.has(r.case_id)),
    gone: previous.filter(r => !now.has(r.case_id)),
  };
}

/** Why a new run is needed, or null. `commit` is the deployed one, when known. */
export function dueReason(lastRun, { now = Date.now(), commit } = {}) {
  if (!lastRun) return 'never run';
  const days = Math.floor((now - new Date(lastRun.run_at)) / 86_400_000);
  if (days >= DUE_DAYS) return `last run ${days} days ago`;
  if (commit && lastRun.commit_sha && !commit.startsWith(lastRun.commit_sha)) return 'the code changed since the last run';
  return null;
}

/** Runs to delete: older than six months, but never the newest of its kind. */
export function expiredRuns(runs, now = new Date()) {
  const limit = new Date(now);
  limit.setMonth(limit.getMonth() - KEEP_MONTHS);
  const newest = {};
  for (const r of runs) if (!newest[r.kind] || r.run_at > newest[r.kind].run_at) newest[r.kind] = r;
  return runs.filter(r => new Date(r.run_at) < limit && newest[r.kind].id !== r.id).map(r => r.id);
}
