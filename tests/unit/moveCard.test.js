import { describe, it, expect, vi, beforeEach } from 'vitest';

let rows, rpcCalls, rpcError, status;
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'boss' } } }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table) => {
      const q = { select: () => q, eq: () => q, is: () => q, update: () => q,
        maybeSingle: async () => ({ data: rows[table] }), single: async () => ({ data: rows[table] }),
        then: ok => ok({ data: [], error: null }) };
      return q;
    },
    rpc: async (name, args) => { rpcCalls.push(args); return { error: rpcError }; },
  }),
}));
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }));
vi.mock('@/lib/transferMail', () => ({ notifyTransfer: vi.fn() }));
vi.mock('@/lib/collectiveGuard', () => ({ checkCollectiveStatus: async () => (status ? Response.json({ error: status }, { status: 403 }) : null) }));
let member = true;
vi.mock('@/lib/docAccess', () => ({ isActiveMember: async () => member }));

const { PATCH } = await import('@/app/api/transfer-requests/[id]/route');
const accept = () => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify({ action: 'accept' }) }), { params: Promise.resolve({ id: 'r1' }) });

beforeEach(() => {
  rpcCalls = []; rpcError = null; status = null; member = true;
  rows = {
    transfer_requests: { id: 'r1', document_type: 'quote', document_id: 'q1', collective_id: 'c1', from_user_id: 'worker' },
    collective_members: { role: 'owner' },
    quotes: { owner_id: 'worker', collective_id: null },
    profiles: { display_name: 'Boss' },
  };
});

describe('accepting a transfer moves the whole card', () => {
  it('moves it from the sender to the team owner and answers the request with it', async () => {
    expect((await accept()).status).toBe(200);
    expect(rpcCalls).toEqual([{ p_table: 'quotes', p_doc: 'q1', p_from: 'worker', p_to: 'boss', p_collective: 'c1', p_request: 'r1' }]);
  });
  it('is refused when the sender is no longer a member', async () => {
    member = false;
    expect((await accept()).status).toBe(409);
    expect(rpcCalls).toEqual([]);
  });
  it('is refused for a frozen team', async () => {
    status = 'collective_frozen';
    expect((await accept()).status).toBe(403);
    expect(rpcCalls).toEqual([]);
  });
  it('is refused when the request was withdrawn meanwhile, or the card may not move', async () => {
    for (const message of ['request_gone', 'not_movable']) {
      rpcError = { message };
      expect((await accept()).status).toBe(409);
    }
  });
});
