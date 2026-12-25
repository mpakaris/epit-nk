import { describe, it, expect } from 'vitest';
import { cleanSharedWith } from '../../src/lib/sharedWith';
import { tempPassword } from '../../src/lib/tempPassword';

const admin = {
  from() {
    const query = {
      select: () => query,
      eq: () => query,
      in: (_, ids) => { query.ids = ids; return query; },
      then: ok => ok({ data: query.ids.filter(id => id === 'member').map(id => ({ user_id: id })), error: null }),
    };
    return query;
  },
};

describe('cleanSharedWith', () => {
  it('keeps only active members', async () => {
    expect(await cleanSharedWith(admin, ['member', 'stranger'], 'c1')).toEqual({ ids: ['member'] });
  });
  it('refuses sharing a personal document', async () => {
    expect((await cleanSharedWith(admin, ['member'], null)).blocked.status).toBe(403);
  });
  it('refuses a value that is not a list', async () => {
    expect((await cleanSharedWith(admin, '{member}', 'c1')).blocked.status).toBe(400);
  });
  it('treats empty as no sharing', async () => {
    expect(await cleanSharedWith(admin, [], null)).toEqual({ ids: [] });
  });
});

describe('tempPassword', () => {
  it('is new each time and has every character type', () => {
    const all = Array.from({ length: 50 }, () => tempPassword());
    expect(new Set(all).size).toBe(50);
    for (const p of all) {
      expect(p).toHaveLength(14);
      for (const re of [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/]) expect(p).toMatch(re);
    }
  });
});
