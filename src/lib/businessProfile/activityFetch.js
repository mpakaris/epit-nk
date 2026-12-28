// Dates of reviews and photos. Each photo's date costs one search, so earlier dates are reused.

export const PHOTO_LIMIT = 12;
const REVIEW_PAGES = 3;

// SerpApi writes photo dates as day-month-year
const isoDay = (text) => {
  const m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(text || '');
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};

async function reviewDates(dataId, first, lookup) {
  const dates = [];
  let replied = 0;
  let reviewPhotos = 0;
  let page = first;
  for (let i = 0; page; i += 1) {
    const reviews = page.reviews || [];
    dates.push(...reviews.map(r => r.iso_date?.slice(0, 10)).filter(Boolean));
    replied += reviews.filter(r => r.response).length;
    // Photos a client attached to their review come with the review, at no extra cost
    reviewPhotos += reviews.reduce((sum, r) => sum + (r.images?.length || 0), 0);
    const token = page.serpapi_pagination?.next_page_token;
    if (!token || i + 1 >= REVIEW_PAGES) return { dates, replied, reviewPhotos, complete: !token };
    page = await lookup({ engine: 'google_maps_reviews', data_id: dataId, sort_by: 'newestFirst', next_page_token: token }).catch(() => null);
  }
  return { dates, replied, reviewPhotos, complete: false };
}

async function photoDates(items, businessName, known, lookup) {
  const photos = [];
  for (const item of items.slice(0, PHOTO_LIMIT)) {
    if (!item.photo_meta_serpapi_link) continue;
    const query = Object.fromEntries(new URL(item.photo_meta_serpapi_link).searchParams);
    delete query.api_key;
    const key = query.data_id && query.photo_data_id ? query.photo_data_id : item.photo_meta_serpapi_link;
    if (known.has(key)) { photos.push(known.get(key)); continue; }
    const meta = await lookup(query).catch(() => null);
    const date = isoDay(meta?.date);
    if (date) photos.push({ key, date, own: meta.user?.name === businessName });
  }
  return photos;
}

export async function fetchActivity({ listing, pages, known }, lookup) {
  const reviews = await reviewDates(listing.dataId, pages.reviews, lookup);
  const items = pages.photos?.photos || [];
  const photos = await photoDates(items, listing.name, known, lookup);
  return {
    reviews: reviews.dates,
    reviewsComplete: reviews.complete,
    replied: reviews.replied,
    reviewPhotos: reviews.reviewPhotos,
    photos,
    photosComplete: !pages.photos?.serpapi_pagination?.next && photos.length === items.length,
  };
}
