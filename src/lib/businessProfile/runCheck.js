// One profile check: find the business, judge the listing, optionally see where it ranks for its services.
import { serpLookup, LookupError } from './serpapi';
import { normalizeListing, nameMatch, MATCH_THRESHOLD } from './listing';
import { profileChecks } from './checks';
import { profileScore } from './score';
import { fullCheck } from './fullCheck';
import { fetchActivity } from './activityFetch';
import { searchTerms, rankings, competition } from './market';
import { resolveRef } from './ref';
import { spellings } from './spelling';

// Google answers with something nearby even when the business is not there: offer only listings sharing part of the name
const related = (name, listings) => listings.filter(l => nameMatch(name, l.name) > 0);

/** One Maps search for a name: the listing if exactly one matches, else similar names. */
async function searchMaps(name, location, lookup) {
  const found = await lookup({ type: 'search', q: `${name} ${location}` });
  if (found.place_results) {
    const listing = normalizeListing(found.place_results);
    if (listing && nameMatch(name, listing.name) >= MATCH_THRESHOLD) return { listing, candidates: [] };
    return { listing: null, candidates: related(name, listing ? [listing] : []) };
  }
  const results = (found.local_results || []).map(normalizeListing).filter(Boolean);
  const matches = results.filter(r => nameMatch(name, r.name) >= MATCH_THRESHOLD);
  // Two businesses of that name: a person has to choose
  if (matches.length !== 1 || !matches[0].placeId) return { listing: null, candidates: (matches.length ? matches : related(name, results)).slice(0, 5) };
  const { place_results: place } = await lookup({ type: 'place', place_id: matches[0].placeId });
  return { listing: normalizeListing(place) || matches[0], candidates: [] };
}

async function findListing({ ref, name, location, placeId }, lookup) {
  // A link or ID names the business exactly: no searching by name
  if (ref && !placeId) {
    const id = await resolveRef(ref);
    if (!id) throw new LookupError('No business ID found in that. Paste the full Google Maps link of the business.', 400);
    const { place_results: place } = await lookup({ type: 'place', ...id });
    return { listing: normalizeListing(place), candidates: [], byRef: true };
  }
  if (placeId) {
    const { place_results: place } = await lookup({ type: 'place', place_id: placeId });
    return { listing: normalizeListing(place), candidates: [] };
  }
  const first = await searchMaps(name, location, lookup);
  // Similar names that need a choice are only final when one of them is a full match
  if (first.listing || first.candidates.some(c => nameMatch(name, c.name) >= MATCH_THRESHOLD)) return first;

  const web = await lookup({ engine: 'google', q: `${name} ${location}`, gl: 'hu', hl: 'hu' });
  let { candidates } = first;
  for (const spelling of spellings(name, web)) {
    const next = await searchMaps(spelling, location, lookup);
    if (next.listing) return { ...next, searchedAs: spelling };
    if (next.candidates.length) candidates = next.candidates;
  }
  return { listing: null, candidates };
}

export async function runCheck(input, lookup = serpLookup, knownPhotos = async () => new Map()) {
  let searches = 0;
  const counted = (params) => { searches += 1; return lookup(params); };
  const { services, location } = input;

  const { listing, candidates, searchedAs, byRef } = await findListing(input, counted);
  if (!listing) {
    // No profile at all: show what they would be up against
    const market = candidates.length || byRef || !location ? [] : await competition(searchTerms(services), location, counted);
    return { found: false, byRef, candidates: candidates.map(({ name, address, placeId, categories }) => ({ name, address, placeId, categories })), market, searches };
  }

  let activity = null;
  if ((input.full || input.activity) && listing.dataId) {
    const { facts, pages } = await fullCheck(listing.dataId, counted);
    listing.fetched = facts;
    if (input.activity) activity = await fetchActivity({ listing, pages, known: await knownPhotos(listing.cid) }, counted);
  }
  const checks = profileChecks(listing, services);
  const ranks = input.withRanking ? await rankings(listing, searchTerms(services, listing), counted) : [];
  return { found: true, searchedAs, activity, listing, checks, score: profileScore(checks), rankings: ranks, searches };
}
