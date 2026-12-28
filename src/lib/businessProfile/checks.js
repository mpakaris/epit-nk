// What a listing has and lacks. Pure rules, no network.
// status: ok | weak | missing | unknown (public data cannot show it, so someone has to look).
// `advice` says what to fix; for unknown items it says what to check by hand and how.
import { plain } from './listing';

const check = (id, label, status, value, advice = null) => ({ id, label, status, value, advice: status === 'ok' ? null : advice });
const filled = (id, label, value, advice) => check(id, label, value ? 'ok' : 'missing', value || 'Not shown', advice);
const byCount = (n, enough) => (n >= enough ? 'ok' : n ? 'weak' : 'missing');

function replyCheck({ fetched }) {
  if (!fetched?.reviews.length) {
    return check('replies', 'Owner replies', 'unknown', 'Not looked up', 'Open the profile, go to Reviews, and see whether each review has an answer. Or run a Full check.');
  }
  const replied = fetched.reviews.filter(r => r.replied).length;
  return check('replies', 'Owner replies', replied === fetched.reviews.length ? 'ok' : 'weak',
    `${replied} of the newest ${fetched.reviews.length} answered`, 'Reply to every review, with the owner’s approval.');
}

function reviewChecks(listing, now) {
  const { rating, reviewCount, shownReviews, fetched } = listing;
  const dates = (fetched?.reviews.length ? fetched.reviews : shownReviews).map(r => Date.parse(r.date)).filter(Number.isFinite);
  const latest = dates.length ? Math.max(...dates) : null;
  return [
    check('reviews', 'Number of reviews', byCount(reviewCount, 10), String(reviewCount), 'Ask every client for a review after each job.'),
    check('rating', 'Rating', !rating ? 'missing' : rating >= 4.3 ? 'ok' : 'weak', rating ? `${rating} of 5` : 'No rating yet',
      'Ask every client for a review, and reply calmly to weak ones.'),
    check('recent', 'Recent reviews', !latest ? (reviewCount ? 'unknown' : 'missing') : now - latest < 90 * 864e5 ? 'ok' : 'weak',
      latest ? `Newest seen: ${new Date(latest).toISOString().slice(0, 10)}` : 'No dates available',
      reviewCount && !latest ? 'Open Reviews, sort by Newest, and see whether one is from the last 3 months.' : 'No new review seen in 3 months. Ask recent clients.'),
    replyCheck(listing),
  ];
}

function photoCheck({ hasPhoto, fetched }) {
  if (fetched && fetched.photos !== null) {
    const { photos, morePhotos } = fetched;
    return check('photos', 'Photos', morePhotos ? 'ok' : byCount(photos, 10), `${photos}${morePhotos ? '+' : ''}`,
      'Add recent photos of finished work, with the client’s permission.');
  }
  return check('photos', 'Photos', hasPhoto ? 'unknown' : 'missing', hasPhoto ? 'At least one; not counted' : 'None seen',
    'Open Photos and count them: aim for 10 or more recent ones of finished work. Or run a Full check.');
}

/** Which of the given services appear in the listing's categories, name or description. */
function serviceCheck(listing, services) {
  if (!services.length) return [];
  const text = plain([listing.name, listing.description, ...listing.categories].join(' '));
  const absent = services.filter(s => !text.includes(plain(s)));
  return [check('services', 'Your services in the profile', absent.length ? 'unknown' : 'ok',
    absent.length ? `Not seen: ${absent.join(', ')}` : 'All found',
    'In the profile, open Services and check that each one is listed. Public data does not show that list.')];
}

export function profileChecks(listing, services = [], now = Date.now()) {
  const { fetched } = listing;
  return [
    check('claimed', 'Ownership', listing.unclaimed ? 'missing' : 'unknown', listing.unclaimed ? 'Unclaimed' : 'No "unclaimed" mark',
      listing.unclaimed ? 'Claim and verify the profile with Google. Nothing else can be edited before that.' : 'Ask the owner to search their business name while signed in: they should see edit buttons.'),
    filled('category', 'Category', listing.categories.join(', '), 'Choose the most exact main category.'),
    check('address', 'Address or service area', listing.address ? 'ok' : 'unknown', listing.address || 'Not shown',
      'Ask the owner to open Edit profile, then Location, and confirm a service area is set.'),
    filled('phone', 'Phone', listing.phone, 'Add the number clients should call.'),
    filled('website', 'Website', listing.website, 'Link a website, for example the free OkosSzaki page.'),
    filled('hours', 'Opening hours', listing.hours.length ? `${listing.hours.length} days listed` : '', 'Add opening hours, including holidays.'),
    photoCheck(listing),
    check('description', 'Description', listing.description ? 'ok' : 'unknown', listing.description || 'Not visible in public data',
      'Open the profile’s About tab. If there is no description, write one with the trade, services and area.'),
    ...reviewChecks(listing, now),
    ...(!fetched ? [] : [fetched.posts === null
      ? check('posts', 'Posts', 'unknown', 'Lookup failed', 'Open the profile and look for posts under Updates.')
      : check('posts', 'Posts', fetched.posts ? 'ok' : 'missing', String(fetched.posts), 'Publish a short post with a photo of recent work.')]),
    ...serviceCheck(listing, services),
  ];
}
