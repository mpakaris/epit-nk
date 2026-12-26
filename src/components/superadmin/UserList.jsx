'use client';

import { LIMIT } from '@/lib/textLimits';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { Page, Loading, Section, Row, Chips, useLoad, money, ago, date } from './ui';
import NewUserDialog from './NewUserDialog';

const FILTERS = [['all', 'All'], ['premium', 'Premium'], ['trial', 'Trial'], ['basic', 'Basic'], ['free', 'Free'], ['problems', 'Problems']];

const onTrial = u => u.storedTier === 'trial' && new Date(u.trialEndsAt) > new Date();
const matches = (u, filter) => filter === 'all'
  || (filter === 'problems' ? u.problems > 0 : filter === 'trial' ? onTrial(u) : u.tier === filter && !onTrial(u));

export const planText = (u) => (u.role === 'superadmin' ? 'Superadmin'
  : u.storedTier === 'trial' ? (new Date(u.trialEndsAt) > new Date() ? `Trial until ${date(u.trialEndsAt)}` : 'Trial expired')
    : u.tier[0].toUpperCase() + u.tier.slice(1));

export default function UserList() {
  const { id: openId } = useParams();
  const { data, error, reload } = useLoad('/api/superadmin/users');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [creating, setCreating] = useState(false);

  const term = search.trim().toLowerCase();
  const users = (data?.users || []).filter(u => matches(u, filter) && `${u.name} ${u.email}`.toLowerCase().includes(term));

  return (
    <Page
      title="Users"
      sub={data ? `${data.users.length} accounts · amounts are AI cost this month` : undefined}
      actions={<button type="button" className="sa-btn" onClick={() => setCreating(true)}>New user</button>}
    >
      <input className="sa-input" type="search" maxLength={LIMIT.search} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name or email" aria-label="Search users" />
      <Chips options={FILTERS} value={filter} onChange={setFilter} />
      {!data ? <Loading error={error} retry={reload} /> : (
        <Section empty="No account matches.">
          {users.map(u => (
            <Row
              key={u.id}
              href={`/superadmin/users/${u.id}`}
              active={u.id === openId}
              tone={u.problems ? 'bad' : undefined}
              title={u.name}
              sub={[planText(u), u.deletionAt && 'deletion requested', u.teams > 0 && `${u.teams} team${u.teams > 1 ? 's' : ''}`, `seen ${ago(u.lastSignIn)}`].filter(Boolean).join(' · ')}
              right={money(u.aiMicro)}
            />
          ))}
        </Section>
      )}
      {creating && <NewUserDialog onClose={() => setCreating(false)} onCreated={reload} />}
    </Page>
  );
}
