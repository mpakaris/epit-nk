// Before us, with us, after us: sorts a business's checks by its client dates. Pure.
import { changes } from './history';

export function phaseOf(createdAt, client) {
  if (!client) return null;
  const day = createdAt.slice(0, 10);
  // A check taken on the first day is the starting point
  if (day <= client.since) return 'before';
  return client.until && day > client.until ? 'after' : 'with';
}

const snapshot = (check) => check && { id: check.id, createdAt: check.createdAt, score: check.result.score?.value ?? null };

/** `checks` oldest first. The baseline is the last check before the start; the others are the latest of their time. */
export function journey(checks, client) {
  if (!client) return null;
  const [before, withUs, after] = ['before', 'with', 'after'].map(p => checks.filter(c => phaseOf(c.createdAt, client) === p).at(-1) || null);
  return {
    before: snapshot(before),
    with: snapshot(withUs),
    after: snapshot(after),
    improved: before && withUs ? changes(before.result, withUs.result) : null,
    since: withUs && after ? changes(withUs.result, after.result) : null,
  };
}
