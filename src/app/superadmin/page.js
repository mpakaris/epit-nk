'use client';

import { Page, Loading, Section, Row, Stats, useLoad, money, ago } from '@/components/superadmin/ui';
import { formatEur } from '@/lib/prices';

export default function Today() {
  const { data, error, reload } = useLoad('/api/superadmin/overview');
  return (
    <Page title="Today" sub={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
      actions={<button type="button" className="sa-btn" onClick={reload}>Refresh</button>}>
      {!data ? <Loading error={error} retry={reload} /> : (
        <>
          <Stats items={[[data.users, 'Users'], [data.newThisWeek, 'New this week'], [data.paying, 'Paying'], [formatEur(data.monthlyEur, 'en'), 'Per month'], [money(data.aiMicro), 'AI this month']]} />
          <div className="sa-cols">
            <Section title="Needs attention" empty="Nothing needs you.">
              {data.attention.map(a => <Row key={a.id} tone={a.tone} title={a.title} sub={a.sub} href={a.href} right="Open" />)}
            </Section>
            <Section title="Latest activity">
              {data.latest.map(a => <Row key={a.id} title={a.user_name || 'Unknown'} sub={[a.action, a.target_name].filter(Boolean).join(' · ')} right={ago(a.created_at)} href={a.user_id ? `/superadmin/users/${a.user_id}` : undefined} />)}
            </Section>
          </div>
        </>
      )}
    </Page>
  );
}
