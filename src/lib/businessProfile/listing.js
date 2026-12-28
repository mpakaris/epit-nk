// Turns SerpApi's two result shapes into one listing, and decides whether a listing is the business asked for.

const list = (value) => (Array.isArray(value) ? value : value ? [value] : []);

export function normalizeListing(raw) {
  if (!raw?.title) return null;
  const reviews = list(raw.user_reviews?.most_relevant);
  return {
    name: raw.title,
    placeId: raw.place_id || null,
    dataId: raw.data_id || null,
    cid: raw.data_cid || null,
    mapsUrl: raw.data_cid ? `https://www.google.com/maps?cid=${encodeURIComponent(raw.data_cid)}` : null,
    position: raw.gps_coordinates?.latitude != null ? raw.gps_coordinates : null,
    categories: list(raw.types?.length ? raw.types : raw.type),
    address: raw.address || null,
    phone: raw.phone || null,
    website: raw.website || null,
    hours: list(raw.hours?.length ? raw.hours : raw.operating_hours && Object.entries(raw.operating_hours).map(([day, time]) => ({ [day]: time }))),
    description: typeof raw.description === 'string' ? raw.description : raw.description?.snippet || null,
    rating: raw.rating ?? null,
    reviewCount: raw.reviews ?? 0,
    hasPhoto: Boolean(raw.thumbnail || raw.images?.length),
    unclaimed: raw.unclaimed_listing === true,
    shownReviews: reviews.map(r => ({ date: r.date_iso8601 || null })),
  };
}

export const plain = (text) => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const words = (text) => plain(text).split(/[^a-z0-9]+/).filter(w => w.length > 1);

/** Share of the searched name's words found in the listing name, 0 to 1. Word order does not matter. */
export function nameMatch(searched, listed) {
  const wanted = words(searched);
  if (!wanted.length) return 0;
  const found = new Set(words(listed));
  return wanted.filter(w => found.has(w)).length / wanted.length;
}

export const MATCH_THRESHOLD = 0.75;
