import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as crypto from 'crypto';

const { state } = vi.hoisted(() => {
  process.env.CREEM_WEBHOOK_SECRET = 'test-secret';
  process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID = 'prod_small';
  return { state: {} };
});

const admin = {
  from(table) {
    const filters = [];
    let write = null;
    const result = () => {
      if (write) {
        state.writes.push([table, write]);
        return { error: state.writeError ?? null };
      }
      if (state.readError === table) return { data: null, error: { message: 'down' } };
      const data = (state.rows[table] || []).find(r => filters.every(([c, v]) => r[c] === v)) ?? null;
      return { data, error: null };
    };
    const query = {
      select: () => query,
      eq: (c, v) => { filters.push([c, v]); return query; },
      is: () => query,
      in: () => query,
      update: v => { write = v; return query; },
      upsert: v => { write = v; return query; },
      insert: v => { write = v; return query; },
      single: async () => result(),
      maybeSingle: async () => result(),
      then: (ok, fail) => Promise.resolve(result()).then(ok, fail),
    };
    return query;
  },
};

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user }, error: null }) } }),
}));
vi.mock('@/lib/email', () => ({ sendEmail: async () => {} }));
vi.mock('@/lib/emailTemplates', () => ({ wrapEmail: h => h }));
vi.mock('@/lib/audit', () => ({ logAudit: e => state.audit.push(e.action) }));
vi.mock('@/lib/billing', () => ({ grantPlan: vi.fn(), endPlan: vi.fn() }));
vi.mock('@/lib/downgradeLock', () => ({ retractPendingInvitations: vi.fn() }));

const { checkCollectiveBilling } = await import('../../src/lib/collectiveBilling');
const webhook = await import('../../src/app/api/webhooks/creem/route');
const checkout = await import('../../src/app/api/checkout/route');
const status = await import('../../src/app/api/subscriptions/status/route');

const COL = '11111111-1111-1111-1111-111111111111';
const owner = { collective_id: COL, user_id: 'owner', role: 'owner', status: 'active' };

beforeEach(() => {
  Object.assign(state, {
    user: { id: 'intruder', email: 'i@example.test' },
    rows: { collectives: [{ id: COL, deleted_at: null, creem_subscription_id: 'sub_1' }], collective_members: [owner] },
    writes: [], audit: [], readError: null, writeError: null,
  });
  vi.stubGlobal('fetch', vi.fn());
});

const check = args => checkCollectiveBilling(admin, { collectiveId: COL, ...args });

describe('checkCollectiveBilling', () => {
  it('allows the active owner', async () => expect(await check({ userId: 'owner' })).toBe('allowed'));
  it('denies anyone else', async () => expect(await check({ userId: 'intruder' })).toBe('denied'));
  it('denies an owner who has left', async () => {
    state.rows.collective_members = [{ ...owner, status: 'left' }];
    expect(await check({ userId: 'owner' })).toBe('denied');
  });
  it('allows a renewal of the recorded subscription', async () => {
    expect(await check({ userId: null, subscriptionId: 'sub_1' })).toBe('allowed');
  });
  it('denies a deleted collective, also for a renewal', async () => {
    state.rows.collectives[0].deleted_at = '2026-01-01';
    expect(await check({ userId: 'owner', subscriptionId: 'sub_1' })).toBe('denied');
  });
  it('denies a malformed ID', async () => {
    expect(await checkCollectiveBilling(admin, { userId: 'owner', collectiveId: 'x' })).toBe('denied');
  });
  it('reports a failed lookup as an error', async () => {
    state.readError = 'collectives';
    expect(await check({ userId: 'owner' })).toBe('error');
  });
});

function deliver(userId, signature) {
  const body = JSON.stringify({
    eventType: 'subscription.active',
    object: { id: 'sub_new', product: { id: 'prod_small' }, metadata: { userId, collectiveId: COL } },
  });
  const sig = signature ?? crypto.createHmac('sha256', 'test-secret').update(body).digest('hex');
  return webhook.POST(new Request('http://x', { method: 'POST', headers: { 'creem-signature': sig }, body }));
}
const addonWrites = () => state.writes.filter(([t]) => t === 'collectives' || t === 'subscriptions');

describe('Creem webhook, collective add-on', () => {
  it('writes for the owner', async () => {
    expect((await deliver('owner')).status).toBe(200);
    expect(addonWrites().map(([t]) => t)).toEqual(['collectives', 'subscriptions']);
  });
  it('writes nothing for anyone else', async () => {
    expect((await deliver('intruder')).status).toBe(200);
    expect(addonWrites()).toEqual([]);
    expect(state.audit).toContain('Collective payment blocked — not owner');
  });
  it('asks Creem to retry when the lookup fails', async () => {
    state.readError = 'collective_members';
    expect((await deliver('owner')).status).toBe(500);
    expect(addonWrites()).toEqual([]);
  });
  it('asks Creem to retry when a write fails', async () => {
    state.writeError = { message: 'down' };
    expect((await deliver('owner')).status).toBe(500);
  });
  it('rejects a signature of the wrong length', async () => {
    expect((await deliver('owner', 'abc')).status).toBe(401);
  });
});

const post = body => new Request('http://x', { method: 'POST', body: JSON.stringify(body) });

describe('foreign IDs', () => {
  it('checkout refuses another user\'s collective without calling Creem', async () => {
    const res = await checkout.POST(post({ productId: 'prod_small', collectiveId: COL }));
    expect(res.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('status refuses another user\'s subscription without calling Creem', async () => {
    state.rows.subscriptions = [{ id: 1, creem_subscription_id: 'sub_1', user_id: 'owner' }];
    const res = await status.POST(post({ subscriptionId: 'sub_1' }));
    expect(res.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });
});
