// Score 0-10. Points per check, 10 in total. OK earns all, weak earns half, missing nothing.
// Items nobody could check are left out and reported, so the score never guesses.
export const POINTS = {
  reviews: 2, rating: 1, recent: 1, replies: 1, photos: 1,
  website: 1, hours: 1, phone: 0.5, category: 0.5, description: 0.5, address: 0.5,
};
const EARNED = { ok: 1, weak: 0.5, missing: 0 };
const UNCLAIMED_CAP = 3;

export function profileScore(checks) {
  let earned = 0;
  let known = 0;
  for (const { id, status } of checks) {
    if (!(id in POINTS) || !(status in EARNED)) continue;
    known += POINTS[id];
    earned += POINTS[id] * EARNED[status];
  }
  if (!known) return null;
  const capped = checks.some(c => c.id === 'claimed' && c.status === 'missing');
  const value = Math.round((earned / known) * 100) / 10;
  return { value: capped ? Math.min(value, UNCLAIMED_CAP) : value, checked: known, capped };
}
