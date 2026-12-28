import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cancelCascades } from '../../src/lib/billingPlans';

const state = { user: null, rows: [], teams: [], dbDown: false, teamsDown: false, owns: true };
let writes; let creemCalls; let audits; let alerts;

function query(table) {
  const filters = {};
  const rows = () => {
    if (table === 'subscriptions') return state.rows.filter(r => (!filters.product_family || filters.product_family.includes(r.product_family)) && (!filters.creem_subscription_id || r.creem_subscription_id === filters.creem_subscription_id) && (!filters.like || r.creem_subscription_id.startsWith('sub_')) && (!filters.collective_id || r.collective_id === filters.collective_id));
    if (table === 'collective_members') return filters.role === 'owner' ? state.teams.map(t => ({ collective_id: t.id })) : [];
    if (table === 'collectives') return state.teams;
    return [{ display_name: 'Me' }];
  };
  const result = () => ((state.dbDown && table === 'subscriptions') || (state.teamsDown && table === 'collective_members') ? { data: null, error: { message: 'down' } } : { data: rows(), error: null });
  const q = {
    select: () => q, is: () => q, not: () => q, neq: () => q, like: (k, v) => { filters.like = v; return q; }, order: () => q, limit: () => q,
    eq: (k, v) => { filters[k] = v; return q; },
    in: (k, v) => { filters[k] = v; return q; },
    update: values => { writes.push({ table, values }); return q; },
    maybeSingle: async () => ({ ...result(), data: rows()[0] || null }),
    single: async () => ({ ...result(), data: rows()[0] || null }),
    then: (ok, bad) => Promise.resolve(result()).then(ok, bad),
  };
  return q;
}

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user }, error: null }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: query }) }));
vi.mock('@/lib/subscriptionOwnership', () => ({ ownsSubscription: async () => state.owns }));
vi.mock('@/lib/audit', () => ({ logAudit: e => audits.push(e.action) }));
vi.mock('@/lib/alertOwner', () => ({ alertOwner: async label => { alerts.push(label); } }));
vi.mock('@/lib/email', () => ({ sendEmail: async () => {} }));
vi.mock('@/lib/emailTemplates', () => ({ wrapEmail: h => h }));

const cancel = await import('../../src/app/api/subscriptions/cancel/route');
const resume = await import('../../src/app/api/subscriptions/resume/route');
const req = id => new Request('http://x', { method: 'POST', body: JSON.stringify({ subscriptionId: id }) });
const row = (id, product_family, status = 'active') => ({ creem_subscription_id: id, product_family, status });
const team = { id: 'c1', name: 'Team', creem_subscription_id: 'sub_team' };

beforeEach(() => {
  Object.assign(state, { user: { id: 'me', email: 'me@a.test' }, rows: [row('sub_b', 'basic')], teams: [], dbDown: false, teamsDown: false, owns: true });
  writes = []; creemCalls = []; audits = []; alerts = [];
  vi.stubGlobal('fetch', vi.fn(async url => {
    creemCalls.push(url);
    return Response.json({ current_period_end_date: '2027-01-27T00:00:00Z' });
  }));
});

describe('cancelling Basic', () => {
  it('cancels only that subscription and records it as Basic', async () => {
    expect((await cancel.POST(req('sub_b'))).status).toBe(200);
    expect(creemCalls).toHaveLength(1);
    expect(audits).toContain('Basic subscription cancelled');
  });
  it('refuses a stranger on cancel and resume without calling Creem', async () => {
    state.owns = false;
    expect((await cancel.POST(req('sub_other'))).status).toBe(403);
    expect((await resume.POST(req('sub_other'))).status).toBe(403);
    expect(creemCalls).toHaveLength(0);
  });
  it('stops before Creem when the plan cannot be read', async () => {
    state.dbDown = true;
    expect((await cancel.POST(req('sub_b'))).status).toBe(500);
    expect(creemCalls).toHaveLength(0);
  });
  it('never falls back to the Premium plan when Creem does not know the Basic one', async () => {
    state.rows.push(row('sub_p', 'premium'));
    fetch.mockImplementation(async url => { creemCalls.push(url); return Response.json({ message: 'not found' }, { status: 404 }); });
    expect((await cancel.POST(req('sub_b'))).status).toBe(404);
    expect(creemCalls.some(u => u.includes('sub_p'))).toBe(false);
  });
  it('leaves a paid team running while Premium is still live', async () => {
    state.rows.push(row('sub_p', 'premium'));
    state.teams = [team];
    await cancel.POST(req('sub_b'));
    expect(creemCalls.some(u => u.includes('sub_team'))).toBe(false);
  });
  it('cancels the paid team when no other plan is left', async () => {
    state.teams = [team];
    await cancel.POST(req('sub_b'));
    expect(creemCalls.some(u => u.includes('sub_team/cancel'))).toBe(true);
  });
});

describe('a team Creem does not cancel', () => {
  // The personal cancel succeeds; the team cancel answers as given.
  const creem = ({ cancelThrows = false, status = 'active' } = {}) => fetch.mockImplementation(async url => {
    creemCalls.push(url);
    if (url.includes('sub_team/cancel')) {
      if (cancelThrows) throw new Error('offline');
      return Response.json({ message: 'no' }, { status: 400 });
    }
    if (url.includes('subscription_id=sub_team')) return Response.json({ status });
    return Response.json({ current_period_end_date: '2027-01-27T00:00:00Z' });
  });
  const teamWrites = () => writes.filter(w => w.table === 'collectives' && w.values.subscription_status);
  const run = async () => (await cancel.POST(req('sub_b'))).json();
  beforeEach(() => { state.teams = [team]; });

  it.each([[{}], [{ cancelThrows: true }]])('stays active and is reported: %j', async options => {
    creem(options);
    const body = await run();
    expect(body.failed_collectives).toEqual([{ name: 'Team' }]);
    expect(teamWrites()).toEqual([]);
    expect(alerts).toHaveLength(1);
    expect(audits).toContain('Collective subscription cancel failed');
  });
  it('counts as cancelled when Creem already has it scheduled', async () => {
    creem({ status: 'scheduled_cancel' });
    expect((await run()).failed_collectives).toEqual([]);
    expect(teamWrites()).toHaveLength(1);
  });
  it('is left alone, without a warning, when it has already ended', async () => {
    creem({ status: 'canceled' });
    expect((await run()).failed_collectives).toEqual([]);
    expect(teamWrites()).toEqual([]);
  });
  it('is reported when only a checkout ID is stored', async () => {
    state.teams = [{ ...team, creem_subscription_id: 'ch_1' }];
    expect((await run()).failed_collectives).toEqual([{ name: 'Team' }]);
    expect(creemCalls.some(u => u.includes('ch_1'))).toBe(false);
  });
  it('says so when the teams cannot be read', async () => {
    state.teamsDown = true;
    expect((await run()).teams_unchecked).toBe(true);
    expect(alerts).toHaveLength(1);
  });
});

describe('cancelCascades', () => {
  it('keeps the old behaviour for Premium and unknown plans', () => {
    for (const family of ['premium', 'bundle', undefined]) {
      expect(cancelCascades({ family, subscriptionId: 'x', rows: [] })).toBe(true);
    }
  });
});
