import { describe, it, expect, vi, beforeEach } from 'vitest';
import { nameMatch, normalizeListing } from '@/lib/businessProfile/listing';
import { profileChecks } from '@/lib/businessProfile/checks';
import { parseRef, resolveRef } from '@/lib/businessProfile/ref';
import { perPeriod, activityAdvice } from '@/lib/businessProfile/activity';
import { fetchActivity } from '@/lib/businessProfile/activityFetch';
import { journey } from '@/lib/businessProfile/journey';
import { groupChecks, searchGroups } from '@/lib/businessProfile/groups';
import { readDates, keptClients } from '@/lib/businessProfile/clients';
import { purgeChecks } from '@/lib/businessProfile/saved';
import { timeline } from '@/lib/businessProfile/history';
import { profileScore } from '@/lib/businessProfile/score';
import { runCheck } from '@/lib/businessProfile/runCheck';

const { state } = vi.hoisted(() => ({ state: {} }));
vi.mock('@/lib/superadminGuard', () => ({
  requireSuperadmin: async () => (state.role === 'superadmin'
    ? { user: { id: 'sa' }, name: 'SA' }
    : { response: Response.json({ error: 'Forbidden' }, { status: state.role ? 403 : 401 }) }),
}));
vi.mock('@/lib/audit', () => ({ logAudit: async () => {} }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: state.allowed }) }));

const { POST } = await import('../../src/app/api/superadmin/business-profile/route');
const byId = await import('../../src/app/api/superadmin/business-profile/[id]/route');
const { GET } = await import('../../src/app/api/superadmin/business-profile/route');
const history = await import('../../src/app/api/superadmin/business-profile/[id]/history/route');
const clientRoute = await import('../../src/app/api/superadmin/business-profile/[id]/client/route');
const post = (body) => POST(new Request('http://test/x', { method: 'POST', body: JSON.stringify(body) }));
const place = { title: 'Plumbing - Kócs Nándor e.v.', place_id: 'p1', type: ['Plumber'], rating: 5, reviews: 7, gps_coordinates: { latitude: 46.7, longitude: 17.6 } };

describe('business profile check API', () => {
  beforeEach(() => { Object.assign(state, { role: 'superadmin', allowed: true }); vi.stubGlobal('fetch', vi.fn()); });

  it.each([[null, 401], ['user', 403]])('refuses %s without spending a search', async (role, status) => {
    state.role = role;
    expect((await post({ name: 'a', location: 'b' })).status).toBe(status);
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([[null, 401], ['user', 403]])('keeps saved checks from %s', async (role, status) => {
    state.role = role;
    const context = { params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000000' }) };
    expect((await GET()).status).toBe(status);
    expect((await byId.GET(new Request('http://test/x'), context)).status).toBe(status);
    expect((await byId.DELETE(new Request('http://test/x'), context)).status).toBe(status);
    expect((await history.GET(new Request('http://test/x'), context)).status).toBe(status);
    expect((await clientRoute.PUT(new Request('http://test/x', { method: 'PUT', body: '{}' }), context)).status).toBe(status);
  });
  it('needs a name and a location', async () => {
    expect((await post({ name: ' ' })).status).toBe(400);
  });
  it('says which ID is wrong instead of blaming the key', async () => {
    vi.stubEnv('SERP_API_KEY_DEV', 'k');
    fetch.mockResolvedValue(new Response(JSON.stringify({ error: 'Invalid `place_id` parameter.' }), { status: 400 }));
    const res = await post({ ref: 'ChIJaaaaaaaaaaaaaaaaaaaaaaa' });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/does not recognise this ID/);
    vi.unstubAllEnvs();
  });
  it('stops at the rate limit', async () => {
    state.allowed = false;
    expect((await post({ name: 'a', location: 'b' })).status).toBe(429);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('matching and checks', () => {
  it('matches a name in any order and without accents', () => {
    expect(nameMatch('Nandor Kocs', place.title)).toBe(1);
    expect(nameMatch('Nándor Kovács', place.title)).toBeLessThan(0.75);
  });
  it('tells missing from unknown', () => {
    const by = Object.fromEntries(profileChecks(normalizeListing(place), ['plumber', 'roofing']).map(c => [c.id, c]));
    expect(by.website.status).toBe('missing');
    expect(by.description.status).toBe('unknown');
    expect(by.services.value).toBe('Not seen: roofing');
  });
  it('does not pick between two businesses of the same name', async () => {
    const lookup = vi.fn(async () => ({ local_results: [place, { ...place, place_id: 'p2' }] }));
    const result = await runCheck({ name: 'Kócs Nándor', location: 'x', services: [] }, lookup);
    expect(result).toMatchObject({ found: false, searches: 1 });
    expect(result.candidates).toHaveLength(2);
  });
  it('offers no unrelated business when the name is not there', async () => {
    const lookup = vi.fn(async () => ({ place_results: { title: 'Matrix Gym', place_id: 'g' } }));
    const result = await runCheck({ name: 'Ákos Mikodi-Bana', location: 'Keszthely', services: [] }, lookup);
    expect(result).toMatchObject({ found: false, candidates: [] });
    // Maps, web search for the spelling, then the reversed name
    expect(result.searches).toBe(3);
    expect(result.market).toEqual([]);
  });
  it('finds a name typed without accents and in the other order', async () => {
    const lookup = vi.fn(async (p) => {
      if (p.engine === 'google') return { organic_results: [{ title: 'KÓCS NÁNDOR egyéni vállalkozó' }] };
      return p.q === 'Kócs Nándor Balaton' ? { place_results: place } : {};
    });
    const result = await runCheck({ name: 'Nandor Kocs', location: 'Balaton', services: [] }, lookup);
    expect(result).toMatchObject({ found: true, searchedAs: 'Kócs Nándor', searches: 3 });
  });
  it('counts the searches, ranking included', async () => {
    const lookup = vi.fn(async (p) => (p.q?.startsWith('plumber') ? { local_results: [{ title: 'Other', place_id: 'z' }, place] } : { place_results: place }));
    const result = await runCheck({ name: 'Kócs Nándor', location: 'x', services: ['plumber'], withRanking: true }, lookup);
    expect(result.searches).toBe(2);
    expect(result.rankings[0].position).toBe(2);
    // Anchored to the business, or Google ranks for the server's own area
    expect(lookup).toHaveBeenLastCalledWith({ type: 'search', q: 'plumber', ll: '@46.7,17.6,12z' });
  });
  it('scores only what could be checked', () => {
    expect(profileScore([{ id: 'reviews', status: 'weak' }, { id: 'website', status: 'ok' }, { id: 'photos', status: 'unknown' }]))
      .toEqual({ value: 6.7, checked: 3, capped: false });
    expect(profileScore([{ id: 'claimed', status: 'missing' }, { id: 'website', status: 'ok' }]).value).toBe(3);
  });
  it('shows the competition when there is no profile', async () => {
    const lookup = vi.fn(async (p) => (p.q === 'drywall x' ? { local_results: [{ title: 'Other', reviews: 30 }] } : {}));
    const result = await runCheck({ name: 'Nobody Here', location: 'x', services: ['drywall'] }, lookup);
    expect(result.market[0]).toMatchObject({ service: 'drywall', count: 1, level: 'low', reviewGoal: 30 });
  });
  it('reads a business from a link or an ID, and nothing from other sites', async () => {
    const cid = { data_cid: '4885444376996562773' };
    expect(parseRef('https://www.google.com/maps?cid=4885444376996562773')).toEqual(cid);
    expect(parseRef('https://www.google.hu/maps/place/X/@46,17z/data=!3m1!1s0x2e1bc870be086649:0x43cc95c6d4cf4755')).toEqual(cid);
    expect(parseRef('ChIJSWYIvnDIGy4RVUfP1MaVzEM')).toEqual({ place_id: 'ChIJSWYIvnDIGy4RVUfP1MaVzEM' });
    expect(parseRef('https://google.com.evil.test/maps?cid=4885444376996562773')).toBeNull();
    const request = vi.fn();
    expect(await resolveRef('http://169.254.169.254/latest', request)).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
  it('keeps the result when one of the extra lookups fails', async () => {
    const lookup = vi.fn(async (p) => {
      if (p.engine === 'google_maps_posts') throw new Error('Failed to retrieve Google Maps Posts results.');
      return p.engine ? {} : { place_results: { ...place, data_id: '0x1:0x2' } };
    });
    const result = await runCheck({ ref: '4885444376996562773', services: [], full: true }, lookup);
    expect(result.found).toBe(true);
    expect(result.checks.find(c => c.id === 'posts').status).toBe('unknown');
  });
  it('looks an ID up directly, without a name', async () => {
    const lookup = vi.fn(async () => ({ place_results: place }));
    const result = await runCheck({ ref: '4885444376996562773', name: '', location: '', services: [] }, lookup);
    expect(result).toMatchObject({ found: true, searches: 1 });
    expect(lookup).toHaveBeenCalledWith({ type: 'place', data_cid: '4885444376996562773' });
  });
  it('reports only real changes between checks', () => {
    const at = (id, photos, status, position) => ({ id, createdAt: id, result: {
      score: { value: 5, checked: 9 }, checks: [{ id: 'photos', label: 'Photos', status, value: photos }], rankings: [{ service: 'plumber', position }],
    } });
    const [third, second, first] = timeline([at('a', '8', 'weak', 7), at('b', 'Not counted', 'unknown', 7), at('c', '12', 'ok', 3)]);
    expect(first.changes).toBeNull();
    expect(second.changes).toEqual([]);
    expect(third.changes).toEqual(['Ranking for plumber: #7 → #3']);
    expect(timeline([at('a', '8', 'weak', 7), at('b', '12', 'ok', 7)])[0].changes).toEqual(['Photos: 8 → 12']);
  });
  it('pays for a photo date only once', async () => {
    const link = (id) => ({ photo_meta_serpapi_link: `https://serpapi.com/search.json?engine=google_maps_photo_meta&data_id=1&photo_data_id=${id}` });
    const lookup = vi.fn(async () => ({ date: '26-10-2022', user: { name: 'B' } }));
    const known = new Map([['old', { key: 'old', date: '2021-01-05', own: false }]]);
    const activity = await fetchActivity({ listing: { dataId: '1', name: 'B' }, known, pages: { photos: { photos: [link('old'), link('new')] }, reviews: null } }, lookup);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(activity.photos).toEqual([{ key: 'old', date: '2021-01-05', own: false }, { key: 'new', date: '2022-10-26', own: true }]);
  });
  it('counts replies and the photos clients attach to reviews', async () => {
    const reviews = { reviews: [{ iso_date: '2026-01-02T00:00:00Z', response: {}, images: ['a', 'b'] }, { iso_date: '2025-01-02T00:00:00Z' }] };
    const activity = await fetchActivity({ listing: { dataId: '1' }, known: new Map(), pages: { photos: null, reviews } }, vi.fn());
    expect(activity).toMatchObject({ replied: 1, reviewPhotos: 2 });
  });
  it('shows quiet periods and says to post more often', () => {
    const now = Date.parse('2026-12-28');
    expect(perPeriod(['2026-01-10', '2026-08-05'], now).map(p => p.count)).toEqual([1, 0, 1, 0]);
    expect(activityAdvice('photos', ['2026-01-10'], now)).toMatch(/Nothing new for 12 months/);
    expect(activityAdvice('client photos', [], now)).toMatch(/Ask clients for a photo/);
  });
  it('compares before, with and after by the client dates', () => {
    const at = (day, value) => ({ id: day, createdAt: `${day}T10:00:00Z`, result: { score: { value: Number(value) }, checks: [{ id: 'reviews', label: 'Reviews', status: 'weak', value }] } });
    const result = journey([at('2026-01-01', '3'), at('2026-02-01', '7'), at('2026-05-01', '8')], { since: '2026-01-01', until: '2026-03-01' });
    expect(result.before.score).toBe(3);
    expect(result.improved).toEqual(['Reviews: 3 → 7']);
    expect(result.since).toEqual(['Reviews: 7 → 8']);
    expect(readDates({ since: '2026-03-01', until: '2026-01-01' }).error).toBeTruthy();
  });
  it('groups saved checks by business and finds them without accents', () => {
    const row = (id, cid, score) => ({ id, cid, score, name: 'Kócs Nándor e.v.', location: 'Balaton', createdAt: '2026-01-01T00:00:00Z' });
    const groups = groupChecks([row('b', '1', 6), row('a', '1', 4)]);
    expect(groups).toMatchObject([{ count: 2, firstScore: 4, latest: { id: 'b' } }]);
    expect(searchGroups(groups, 'nandor kocs')).toHaveLength(1);
    expect(searchGroups(groups, 'major')).toHaveLength(0);
  });
  it('clears client dates only when asked to in so many words', () => {
    for (const body of [null, {}, { since: '' }, { until: '2026-01-01' }]) expect(readDates(body).error).toBeTruthy();
    expect(readDates({ since: null })).toEqual({ dates: null });
  });
  it('keeps old checks of current and recent clients only, and still erases rows without a cid', async () => {
    const rows = [['1', null], ['2', '2026-06-01'], ['3', '2024-01-01']].map(([cid, ended_on]) => ({ cid, started_on: '2023-01-01', ended_on }));
    const filters = [];
    const chain = { select: () => chain, is: async () => ({ data: rows }), delete: () => chain, lt: () => chain,
      or: (f) => { filters.push(f); return chain; }, then: (done) => done({ data: [] }) };
    const admin = { from: () => chain };
    const now = Date.parse('2026-12-28');
    expect(await keptClients(admin, now)).toEqual(['1', '2']);
    await purgeChecks(admin, now);
    expect(filters).toEqual(['cid.is.null,cid.not.in.(1,2)']);
  });
});
