import { describe, it, expect, vi } from 'vitest';

const deletes = [];
const updates = [];
let banError = null;
const chain = (table) => {
  let deleting = false;
  const q = {
    select: () => q, is: () => q, in: () => q, neq: () => q, or: () => q, upsert: async () => ({ error: null }),
    maybeSingle: async () => ({ data: null, error: null }), update: () => { updates.push(table); return q; },
    delete: () => { deleting = true; return q; },
    eq: (k, v) => { if (deleting) deletes.push([table, k, v]); return q; },
    then: (ok) => ok({ data: [], error: null }),
  };
  return q;
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: chain, auth: { admin: { getUserById: async () => ({ data: { user: { email: 'a@x.hu' } }, error: null }), deleteUser: async () => ({ error: banError }) } } }) }));
vi.mock('@/lib/creemCancel', () => ({ cancelPaidSubscriptions: async () => {} }));
vi.mock('@/lib/r2', () => ({ r2PublicUrl: k => `https://cdn/${k}` }));
vi.mock('@/lib/mediaUsage', () => ({ deleteFileIfUnused: async () => {} }));

const { softDeleteUser } = await import('@/lib/softDeleteUser');

describe('deleting an account', () => {
  it('removes the public website of that user only', async () => {
    await softDeleteUser('u1');
    expect(deletes.filter(d => d[0] === 'user_websites')).toEqual([['user_websites', 'user_id', 'u1']]);
  });
  it('keeps the profile as it was if the sign-in cannot be removed', async () => {
    banError = { message: 'down' }; updates.length = 0;
    await expect(softDeleteUser('u1')).rejects.toThrow('down');
    expect(updates).not.toContain('profiles');
  });
});
