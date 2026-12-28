// Where a business ranks for a service, and how many others offer it when it has no profile.

export const MAX_SERVICES = 3;
const GENERIC = ['service establishment'];

/** The services to search for: the ones typed, else the profile's own categories. */
export function searchTerms(services, listing) {
  const own = (listing?.categories || []).filter(c => !GENERIC.includes(c.toLowerCase()));
  return (services.length ? services : own).slice(0, MAX_SERVICES);
}

export async function rankings(listing, terms, lookup) {
  // Without a map position Google answers for wherever the search server is
  if (!listing.position) return [];
  const ll = `@${listing.position.latitude},${listing.position.longitude},12z`;
  const rows = [];
  for (const service of terms) {
    const { local_results: results = [] } = await lookup({ type: 'search', q: service, ll });
    const index = results.findIndex(r => r.place_id && r.place_id === listing.placeId);
    rows.push({ service, position: index < 0 ? null : index + 1, searched: results.length, leaders: results.slice(0, 3).map(r => r.title) });
  }
  return rows;
}

// One page of Maps holds 20 results
export const level = (count) => (count >= 15 ? 'high' : count >= 5 ? 'medium' : 'low');

export async function competition(terms, location, lookup) {
  const rows = [];
  for (const service of terms) {
    const { local_results: results = [] } = await lookup({ type: 'search', q: `${service} ${location}`, gl: 'hu' });
    const top = results.slice(0, 3).map(r => ({ name: r.title, rating: r.rating ?? null, reviews: r.reviews ?? 0 }));
    const reviewGoal = Math.max(10, ...top.map(t => t.reviews));
    rows.push({ service, count: results.length, level: level(results.length), top, reviewGoal });
  }
  return rows;
}
