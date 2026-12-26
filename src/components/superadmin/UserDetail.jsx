'use client';

import { useState } from 'react';
import { Page, Loading, Section, Row, Stats, useLoad, money, date, dateTime, ago } from './ui';
import { planText } from './UserList';
import useUserActions from './useUserActions';
import UserDialogs from './UserDialogs';
import AiCalls from './AiCalls';

export default function UserDetail({ id }) {
  const { data, error, reload } = useLoad(`/api/superadmin/users/${id}`);
  const user = data?.profile;
  const actions = useUserActions(user, reload);
  const [dialog, setDialog] = useState(null);
  const back = { href: '/superadmin/users', label: 'Users' };

  if (!data) return <Page title="User" back={back}><Loading error={error} retry={reload} /></Page>;

  const isAdmin = user.role === 'superadmin';
  const open = !isAdmin && !user.deletedAt;
  const aiTotal = data.ai.reduce((s, a) => s + a.micro, 0);
  const sub = data.subscriptions[0];

  return (
    <Page back={back} title={user.name} sub={[user.email, planText(user), `joined ${date(user.createdAt)}`].filter(Boolean).join(' · ')}>
      {open && (
        <div className="sa-actions">
          <button type="button" className="sa-btn sa-btn-primary" onClick={actions.viewAs} disabled={actions.busy}>View as user</button>
          <button type="button" className="sa-btn" onClick={() => setDialog({ type: 'notify' })}>Notify</button>
          <button type="button" className="sa-btn" onClick={() => setDialog({ type: 'more' })} aria-label="More actions">•••</button>
        </div>
      )}
      {user.deletedAt && <p className="sa-alert">Deleted on {date(user.deletedAt)}.</p>}

      {data.diagnosis.map(d => (
        <div key={d.id} className={`sa-alert${d.level === 'info' ? ' sa-alert-info' : ''}`}>
          <span><b>{d.title}</b><br />{d.detail}</span>
          {d.fix && user.email && <button type="button" className="sa-btn" disabled={actions.busy} onClick={() => actions.repair(d)}>Fix</button>}
        </div>
      ))}

      <Stats items={[[money(aiTotal), 'AI this month'], [data.counts.surveys + data.counts.quotes + data.counts.projects, 'Own documents'], [ago(data.lastSignIn), 'Last sign-in']]} />

      <div className="sa-cols">
        <div>
          <Section title="Account">
            <Row title="Plan" sub={[planText(user), sub && `${sub.product_family} ${sub.status.replace('_', ' ')}${sub.period_end ? ` until ${date(sub.period_end)}` : ''}`].filter(Boolean).join(' · ')}
              right={open ? 'Change' : undefined} onClick={open ? () => setDialog({ type: 'plan' }) : undefined} />
            <Row title="Sign-in" sub={[data.provider, user.phone, user.company, user.locale?.toUpperCase()].filter(Boolean).join(' · ') || '–'} />
            <Row title="Documents" sub={`${data.counts.surveys} surveys · ${data.counts.quotes} offers · ${data.counts.projects} projects · ${data.counts.clients} clients`} />
            {data.website && <Row title="Website" sub={`${data.website.slug} · ${data.website.status}`} href={data.website.status === 'published' ? `/pro/${data.website.slug}` : undefined} />}
          </Section>
          <Section title="Teams" empty="Not in a team.">
            {data.teams.map(t => (
              <Row key={t.id} title={t.name} sub={`${t.role} · size ${(t.tier || '–').toUpperCase()} · ${t.status}${t.memberStatus !== 'active' ? ` · membership ${t.memberStatus}` : ''}`}
                right={open ? 'Edit' : undefined} onClick={open ? () => setDialog({ type: 'team', team: t }) : undefined} />
            ))}
          </Section>
          <AiCalls userId={id} title={`AI calls this month, ${data.aiQuota} counted against the quota`} />
        </div>
        <div>
          <Section title="Activity" empty="No activity recorded.">
            {data.activity.map(a => <Row key={a.id} title={a.action} sub={a.target_name} right={dateTime(a.created_at)} />)}
          </Section>
          <Section title="Emails to this address" empty="None.">
            {data.emails.map(e => <Row key={e.id} tone={e.status === 'failed' ? 'bad' : undefined} title={e.subject} sub={e.error_text} right={dateTime(e.created_at)} />)}
          </Section>
        </div>
      </div>

      <UserDialogs dialog={dialog} close={() => setDialog(null)} user={user} actions={actions}
        ownedTeams={data.teams.filter(t => t.role === 'owner').map(t => t.name)} />
    </Page>
  );
}
