export const KIND = { e2e: 'End to end', unit: 'Unit tests' };
export const STATUS = { pass: 'Pass', fail: 'Fail', blocked: 'Blocked', skipped: 'Skipped', todo: 'Not run' };

export const runSummary = (t) => [`${t.pass} pass`, t.fail && `${t.fail} fail`, t.blocked && `${t.blocked} blocked`,
  t.skipped && `${t.skipped} skipped`, t.todo && `${t.todo} not run`].filter(Boolean).join(' · ');

export const runVersion = (r) => [r.commit_sha && `${r.commit_sha}${r.dirty ? ' + local changes' : ''}`,
  r.app_version && `v${r.app_version}`, r.environment === 'live' ? 'live site' : 'local'].filter(Boolean).join(' · ');
