import { requireSuperadmin } from '@/lib/superadminGuard';
import { aiRows, sumCost, revenue, monthStart } from '@/lib/superadminData';

const DAYS = 14;

export async function GET() {
  const { response, admin } = await requireSuperadmin();
  if (response) return response;
  try {
    const start = monthStart();
    const fortnight = new Date(Date.now() - (DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
    const [rows, money, profiles] = await Promise.all([
      aiRows(admin, fortnight < start.slice(0, 10) ? `${fortnight}T00:00:00Z` : start),
      revenue(admin),
      admin.from('profiles').select('id, display_name, email'),
    ]);
    const names = Object.fromEntries((profiles.data || []).map(p => [p.id, p.display_name || p.email]));
    const month = rows.filter(r => r.created_at >= start.slice(0, 10));
    const perDay = Object.fromEntries(sumCost(rows, r => r.created_at.slice(0, 10)).map(d => [d.key, d.micro]));

    return Response.json({
      monthlyEur: money.monthlyEur,
      paying: money.paying,
      aiMicro: month.reduce((s, r) => s + (r.cost_usd_micro || 0), 0),
      aiCalls: month.length,
      days: Array.from({ length: DAYS }, (_, i) => {
        const day = new Date(Date.now() - (DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10);
        return { day, micro: perDay[day] || 0 };
      }),
      byUser: sumCost(month, r => r.user_id).map(c => ({ ...c, name: names[c.key] || 'No user recorded', known: !!names[c.key] })),
      subscriptions: [
        ...money.subs.map(s => ({ userId: s.user_id, name: names[s.user_id] || s.user_id, plan: s.product_family, status: s.status, until: s.period_end, paid: !!s.creem_subscription_id })),
        ...money.teams.map(t => ({ userId: null, name: t.name, plan: `team ${t.collective_tier}`, status: t.subscription_status, until: t.subscription_period_end, paid: true })),
      ],
    });
  } catch (err) {
    console.error('superadmin/money:', err.message);
    return Response.json({ error: 'Could not load the figures.' }, { status: 500 });
  }
}
