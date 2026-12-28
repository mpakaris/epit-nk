import { describe, it, expect, vi } from 'vitest';

const deletes = [];
const chain = (table) => {
  let deleting = false;
  const q = {
    select: () => q, is: () => q, in: () => q, update: () => q,
    delete: () => { deleting = true; return q; },
    eq: (k, v) => { if (deleting) deletes.push([table, k, v]); return q; },
    then: (ok) => ok({ data: [], error: null }),
  };
  return q;
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: chain, auth: { admin: { updateUserById: async () => ({ error: null }) } } }) }));
vi.mock('@/lib/creemCancel', () => ({ cancelPaidSubscriptions: async () => {} }));
vi.mock('@/lib/mediaUsage', () => ({ deleteFileIfUnused: async () => {} }));

const { softDeleteUser } = await import('@/lib/softDeleteUser');

describe('deleting an account', () => {
  it('removes the public website of that user only', async () => {
    await softDeleteUser('u1');
    expect(deletes.filter(d => d[0] === 'user_websites')).toEqual([['user_websites', 'user_id', 'u1']]);
  });
});
