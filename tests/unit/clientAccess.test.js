import { describe, it, expect } from 'vitest';
import { clientBlock } from '@/lib/clientAccess';

// Just enough of the query builder: the first filter values decide what is found
const db = (rows) => ({
  from: (table) => {
    const filters = {};
    const q = {
      select: () => q,
      eq: (k, v) => { filters[k] = v; return q; },
      is: () => q,
      maybeSingle: async () => ({ data: rows[table]?.find(r => Object.entries(filters).every(([k, v]) => r[k] === v)) || null }),
    };
    return q;
  },
});
const admin = db({
  clients: [{ id: 'mine', owner_id: 'me' }, { id: 'theirs', owner_id: 'them' }],
  jobs: [{ id: 'job', client_id: 'theirs' }],
  collective_members: [
    { user_id: 'me', collective_id: 'owned', status: 'active', role: 'owner' },
    { user_id: 'me', collective_id: 'joined', status: 'active', role: 'contributor' },
  ],
});
const status = async (args) => (await clientBlock(admin, { userId: 'me', ...args }))?.status ?? null;

describe('clientBlock', () => {
  it('lets through your own, the current one and the project client', async () => {
    expect(await status({ clientId: 'mine' })).toBeNull();
    expect(await status({})).toBeNull();
    expect(await status({ clientId: 'theirs', currentClientId: 'theirs' })).toBeNull();
    expect(await status({ clientId: 'theirs', jobId: 'job' })).toBeNull();
  });

  it('refuses a client that is not yours', async () => {
    expect(await status({ clientId: 'theirs' })).toBe(404);
    expect(await status({ clientId: 'theirs', jobId: 'other' })).toBe(404);
  });

  it('in a collective only its owner sets or removes a client', async () => {
    expect(await status({ clientId: 'mine', collectiveId: 'owned' })).toBeNull();
    expect(await status({ clientId: 'mine', collectiveId: 'joined' })).toBe(403);
    expect(await status({ clientId: null, currentClientId: 'theirs', collectiveId: 'joined' })).toBe(403);
    expect(await status({ currentClientId: 'theirs', collectiveId: 'joined' })).toBeNull();
    expect(await status({ clientId: 'theirs', jobId: 'job', collectiveId: 'joined' })).toBeNull();
  });
});
