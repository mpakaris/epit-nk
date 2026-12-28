'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Section, Chips, date } from '@/components/superadmin/ui';
import { searchGroups } from '@/lib/businessProfile/groups';

const PHASE = { before: 'Starts later', with: 'With us', after: 'Former client' };
const STATUS = [['all', 'All'], ['lead', 'Leads'], ['client', 'Clients'], ['former', 'Former']];
// No dates, or a start still to come, is a lead
const statusOf = ({ phase }) => ({ with: 'client', after: 'former' }[phase] || 'lead');
const score = (value) => (value === null ? '–' : value);

function Business({ business, busy, onCheckAgain }) {
  const { latest, count, firstScore, firstAt, phase } = business;
  return (
    <div className="sa-bp-business">
      <b>{latest.name}</b>
      <span className="sa-muted">
        {[latest.location, `${count} ${count === 1 ? 'check' : 'checks'}`, `last ${date(latest.createdAt)}`, PHASE[phase]].filter(Boolean).join(' · ')}
      </span>
      {business.fetched.length > 0 && <span className="sa-muted">Fetched: {business.fetched.join(', ')}</span>}
      <span>{latest.found ? (count > 1 ? `Score ${score(firstScore)} → ${score(latest.score)} since ${date(firstAt)}` : `Score ${score(latest.score)} / 10`) : 'No profile found'}</span>
      <div className="sa-bp-actions">
        <Link className="sa-btn" href={`/superadmin/business-profile/new?check=${latest.id}`}>Open and history</Link>
        <button type="button" className="sa-btn sa-btn-primary" disabled={busy !== null} onClick={() => onCheckAgain(latest.id)}>
          {busy === latest.id ? 'Checking…' : 'Check again'}
        </button>
      </div>
    </div>
  );
}

export default function SavedBusinesses({ businesses, busy, onCheckAgain }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const shown = searchGroups(businesses, query).filter(b => status === 'all' || statusOf(b) === status);
  return (
    <>
      <input type="search" className="sa-input" value={query} maxLength={200} placeholder="Is it here already? Name, town or ID"
        aria-label="Search saved businesses" onChange={(e) => setQuery(e.target.value)} />
      <Chips options={STATUS} value={status} onChange={setStatus} />
      <Section title={`${shown.length} of ${businesses.length} businesses`} empty={query ? 'Not saved yet.' : 'Nothing here yet.'}>
        {shown.map(b => <Business key={b.key} business={b} busy={busy} onCheckAgain={onCheckAgain} />)}
      </Section>
    </>
  );
}
