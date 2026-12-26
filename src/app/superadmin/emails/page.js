'use client';

import { LIMIT } from '@/lib/textLimits';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Page, Loading, Section, Row, Chips, useLoad, dateTime } from '@/components/superadmin/ui';

export default function Emails() {
  const [status, setStatus] = useState(useSearchParams().get('status') || '');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`/api/superadmin/email-logs?${new URLSearchParams({ page, status, search })}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  return (
    <Page title="Emails" back={{ href: '/superadmin/more', label: 'More' }}>
      <input className="sa-input" type="search" maxLength={LIMIT.email} value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Recipient address" aria-label="Search by recipient" />
      <Chips options={[['', 'All'], ['failed', 'Failed'], ['sent', 'Sent']]} value={status} onChange={v => { setStatus(v); setPage(1); }} />
      {!data ? <Loading error={error} retry={reload} /> : (
        <Section empty="No emails.">
          {data.logs.map(l => (
            <Row key={l.id} tone={l.status === 'failed' ? 'bad' : undefined} title={l.subject} sub={[l.to_email, l.error_text].filter(Boolean).join(' · ')}
              right={dateTime(l.created_at)} href={l.user_id ? `/superadmin/users/${l.user_id}` : undefined} />
          ))}
        </Section>
      )}
      {pages > 1 && (
        <div className="sa-actions">
          <button type="button" className="sa-btn" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Newer</button>
          <span className="sa-muted">{page} / {pages}</span>
          <button type="button" className="sa-btn" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Older</button>
        </div>
      )}
    </Page>
  );
}
