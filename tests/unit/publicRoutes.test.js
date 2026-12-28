import { PUBLIC_PREFIXES, PUBLIC_EXACT } from '@/lib/publicRoutes';

// Links sent to people without an account must never redirect to the landing page
const isPublic = (path) => PUBLIC_EXACT.includes(path) || PUBLIC_PREFIXES.some(p => path.startsWith(p));

it.each(['/precheck/abc', '/p/abc', '/pro/abc', '/portal', '/invitations/abc'])('%s is public', (path) => {
  expect(isPublic(path)).toBe(true);
});

it('keeps the app private', () => {
  expect(isPublic('/dashboard')).toBe(false);
  expect(isPublic('/projektek')).toBe(false);
  expect(isPublic('/naplo/00000000-0000-0000-0000-000000000000')).toBe(false);
});
