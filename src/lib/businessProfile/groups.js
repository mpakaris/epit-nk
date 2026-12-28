// The saved checks as one entry per business, and the search over them. Pure.
import { plain } from './listing';
import { phaseOf } from './journey';

/** `rows` newest first; `clients` maps cid to its dates. */
export function groupChecks(rows, clients = new Map(), now = new Date().toISOString()) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.cid || `${plain(row.name)}|${plain(row.location)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups].map(([key, checks]) => {
    const [latest] = checks;
    return {
      key, latest, count: checks.length,
      // Everything any of its checks brought back
      fetched: [...new Set(checks.flatMap(c => c.fetched || []))], firstScore: checks.at(-1).score, firstAt: checks.at(-1).createdAt,
      phase: phaseOf(now, clients.get(latest.cid)),
      // Everything someone might type to find it again, including what was asked at the time
      words: plain(checks.flatMap(c => [c.name, c.asked, c.location, c.placeId, c.cid, c.ref]).filter(Boolean).join(' ')),
    };
  });
}

export function searchGroups(groups, query) {
  const wanted = plain(query).split(/\s+/).filter(Boolean);
  return groups.filter(g => wanted.every(w => g.words.includes(w)));
}
