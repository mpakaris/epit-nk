// What changed between checks of the same business.
// Only things both checks could see are compared: a basic check "not knowing" is not a change.

const comparable = (a, b) => a && b && a.status !== 'unknown' && b.status !== 'unknown';

export function changes(before, after) {
  const list = [];
  const old = new Map((before.checks || []).map(c => [c.id, c]));
  for (const check of after.checks || []) {
    const previous = old.get(check.id);
    if (comparable(previous, check) && previous.value !== check.value) list.push(`${check.label}: ${previous.value} → ${check.value}`);
  }
  const positions = new Map((before.rankings || []).map(r => [r.service, r.position]));
  const place = (p) => (p ? `#${p}` : 'not in top 20');
  for (const { service, position } of after.rankings || []) {
    if (positions.has(service) && positions.get(service) !== position) list.push(`Ranking for ${service}: ${place(positions.get(service))} → ${place(position)}`);
  }
  return list;
}

/** Newest first. `checks` are saved rows, oldest first. */
export function timeline(checks) {
  return checks.map(({ id, createdAt, result }, i) => ({
    id,
    createdAt,
    score: result.score?.value ?? null,
    points: result.score?.checked ?? null,
    changes: i ? changes(checks[i - 1].result, result) : null,
  })).reverse();
}
