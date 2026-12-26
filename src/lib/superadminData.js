import { PRICE_EUR } from './prices';

const PAGE = 1000;
const DOCS = ['surveys', 'quotes', 'projects'];
const LIVE = ['active', 'trialing', 'scheduled_cancel', 'past_due'];

/** Every row of a query: PostgREST returns at most 1000 at once, which would cut totals short. */
export async function fetchAll(query) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < PAGE) return rows;
  }
}

export async function authUsers(admin) {
  const users = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw new Error(error.message);
    users.push(...data.users);
    if (data.users.length < PAGE) return users;
  }
}

export const monthStart = () => `${new Date().toISOString().slice(0, 7)}-01T00:00:00Z`;

export const aiRows = (admin, since) => fetchAll(() => admin.from('wa_ai_usage')
  .select('user_id, cost_usd_micro, call_type, model, created_at').gte('created_at', since).order('created_at'));

/** { key: { calls, micro } }, most expensive first. */
export function sumCost(rows, keyOf) {
  const out = {};
  for (const r of rows) {
    const key = keyOf(r) || 'unknown';
    out[key] ||= { key, calls: 0, micro: 0 };
    out[key].calls += 1;
    out[key].micro += r.cost_usd_micro || 0;
  }
  return Object.values(out).sort((a, b) => b.micro - a.micro);
}

/** Locked personal documents per owner. */
export async function lockedByOwner(admin) {
  const out = {};
  for (const table of DOCS) {
    const rows = await fetchAll(() => admin.from(table).select('owner_id')
      .eq('is_read_only', true).is('collective_id', null).is('deleted_at', null).order('id'));
    for (const r of rows) out[r.owner_id] = (out[r.owner_id] || 0) + 1;
  }
  return out;
}

/** What is being paid right now. Amounts from lib/prices.js (EUR, without VAT). */
export async function revenue(admin) {
  const subs = await fetchAll(() => admin.from('subscriptions')
    .select('user_id, creem_subscription_id, product_family, status, period_end').in('status', LIVE).order('created_at'));
  const teams = await fetchAll(() => admin.from('collectives')
    .select('id, name, collective_tier, creem_subscription_id, subscription_status, subscription_period_end, is_inclusive')
    .in('subscription_status', LIVE).order('created_at'));
  const paidSubs = subs.filter(s => s.creem_subscription_id);
  const paidTeams = teams.filter(t => !t.is_inclusive && t.creem_subscription_id);
  const price = (family) => PRICE_EUR[family === 'basic' ? 'basic' : 'premium'];
  const monthlyEur = paidSubs.reduce((sum, s) => sum + price(s.product_family), 0)
    + paidTeams.reduce((sum, t) => sum + (PRICE_EUR[t.collective_tier] || 0), 0);
  return { subs, teams: paidTeams, monthlyEur, paying: paidSubs.length + paidTeams.length };
}
