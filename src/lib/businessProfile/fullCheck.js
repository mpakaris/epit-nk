// Three more lookups for what the listing itself leaves out: photo count, owner replies, posts.
// Each is a bonus: when one fails, its item stays "check by hand" and the rest of the result survives.
export async function fullCheck(dataId, lookup) {
  const attempt = (engine, extra) => lookup({ engine, data_id: dataId, ...extra }).catch((err) => {
    console.error(`${engine} failed:`, err.message);
    return null;
  });
  const photos = await attempt('google_maps_photos');
  const reviews = await attempt('google_maps_reviews', { sort_by: 'newestFirst' });
  const posts = await attempt('google_maps_posts');
  const facts = {
    photos: photos ? photos.photos?.length || 0 : null,
    morePhotos: Boolean(photos?.serpapi_pagination?.next),
    reviews: (reviews?.reviews || []).map(r => ({ date: r.iso_date || null, replied: Boolean(r.response) })),
    posts: posts ? posts.posts?.length || 0 : null,
  };
  // The raw pages are reused for the activity dates, so nothing is fetched twice
  return { facts, pages: { photos, reviews } };
}
