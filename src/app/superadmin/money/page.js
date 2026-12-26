'use client';

import { Page, Loading, Section, Row, Stats, useLoad, money, date } from '@/components/superadmin/ui';
import { formatEur } from '@/lib/prices';
import AiCalls from '@/components/superadmin/AiCalls';

export default function Money() {
  const { data, error, reload } = useLoad('/api/superadmin/money');
  if (!data) return <Page title="Money"><Loading error={error} retry={reload} /></Page>;
  const max = Math.max(...data.days.map(d => d.micro), 1);
  return (
    <Page title="Money" sub="This month. Plan prices without VAT; AI cost in US dollars.">
      <Stats items={[[formatEur(data.monthlyEur, 'en'), 'Paid per month'], [money(data.aiMicro), `AI · ${data.aiCalls} calls`], [data.paying, 'Paying']]} />
      <div className="sa-card sa-chart">
        <div className="sa-muted">AI cost per day, last 14 days · max {money(max)}</div>
        <div role="img" aria-label="Daily AI cost, last 14 days" className="sa-bars">
          {data.days.map(d => <span key={d.day} title={`${d.day}: ${money(d.micro)}`} style={{ height: `${Math.max(2, (d.micro / max) * 100)}%` }} />)}
        </div>
      </div>
      <AiCalls />
      <div className="sa-cols">
        <div>
          <Section title="AI cost by user" empty="No AI calls.">
            {data.byUser.map(u => <Row key={u.key} title={u.name} sub={`${u.calls} calls`} right={money(u.micro)} href={u.known ? `/superadmin/users/${u.key}` : undefined} />)}
          </Section>
          <Section title="Subscriptions" empty="No active subscriptions.">
            {data.subscriptions.map((s, i) => (
              <Row key={i} title={s.name} sub={[s.plan, s.until && `until ${date(s.until)}`, !s.paid && 'set by hand'].filter(Boolean).join(' · ')}
                right={s.status.replace('_', ' ')} href={s.userId ? `/superadmin/users/${s.userId}` : undefined} />
            ))}
          </Section>
        </div>
        <div>
          <Section title="Details and rates">
            <Row title="Older calls" sub="Full log with date filters" href="/superadmin/llm-usage" right="›" />
            <Row title="AI rates" sub="Used to calculate cost" href="/superadmin/ai-pricing" right="›" />
            <Row title="Plan limits and pricing settings" href="/superadmin/pricing" right="›" />
          </Section>
        </div>
      </div>
    </Page>
  );
}
