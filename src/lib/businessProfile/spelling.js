// Google Maps needs the accents and the Hungarian word order ("Kócs Nándor"); people often type neither.
// Ordinary web search is forgiving, so its results show how the name is really written.
import { plain } from './listing';

const words = (text) => String(text || '').match(/[\p{L}\p{N}]+/gu) || [];
const key = (parts) => parts.map(plain).sort().join(' ');
const titleCase = (word) => word.charAt(0).toLocaleUpperCase('hu') + word.slice(1).toLocaleLowerCase('hu');
const accents = (text) => (text.normalize('NFD').match(/\p{M}/gu) || []).length;

/** Other ways to write the searched name, best first. */
export function spellings(name, web) {
  const typed = words(name);
  const seen = new Map();
  const results = [web?.knowledge_graph, ...(web?.organic_results || []), ...(web?.local_results?.places || [])];
  for (const text of results.flatMap(r => (r ? [r.title, r.snippet] : []))) {
    const all = words(text);
    for (let i = 0; i + typed.length <= all.length; i += 1) {
      const run = all.slice(i, i + typed.length);
      if (key(run) !== key(typed)) continue;
      const spelling = run.map(titleCase).join(' ');
      seen.set(spelling, (seen.get(spelling) || 0) + 1);
    }
  }
  const found = [...seen].sort((a, b) => accents(b[0]) - accents(a[0]) || b[1] - a[1]).map(([spelling]) => spelling);
  const reversed = [...words(found[0] || name)].reverse().join(' ');
  const asTyped = typed.join(' ').toLocaleLowerCase('hu');
  return [...new Set([found[0], reversed])].filter(s => s && s.toLocaleLowerCase('hu') !== asTyped);
}
