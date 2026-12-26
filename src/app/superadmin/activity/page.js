'use client';

import { LIMIT } from '@/lib/textLimits';
import { useEffect, useState } from 'react';
import { fetchJson } from '@/lib/api';
import { Page, Loading, Section, Row, dateTime } from '@/components/superadmin/ui';

const SIZE = 50;

export default function Activity() {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(SIZE);
  const [state, setState] = useState({ logs: null, total: 0, error: null });

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(() => {
      fetchJson(`/api/audit?limit=${limit}${search.trim() ? `&userName=${encodeURIComponent(search.trim())}` : ''}`)
        .then(d => !stale && setState({ logs: d.logs, total: d.total, error: null }))
        .catch(err => !stale && setState(s => ({ ...s, error: err.message })));
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [search, limit]);

  return (
    <Page title="Activity" sub={state.logs ? `${state.total} entries` : undefined} back={{ href: '/superadmin/more', label: 'More' }}>
      <input className="sa-input" type="search" maxLength={LIMIT.search} value={search} onChange={e => { setSearch(e.target.value); setLimit(SIZE); }} placeholder="Filter by user name" aria-label="Filter by user name" />
      {state.error && <Loading error={state.error} />}
      {!state.logs ? !state.error && <Loading /> : (
        <Section empty="Nothing recorded.">
          {state.logs.map(l => (
            <Row key={l.id} title={l.action} sub={[l.user_name, l.target_name, l.workspace?.name].filter(Boolean).join(' · ')}
              right={dateTime(l.created_at)} href={l.user_id ? `/superadmin/users/${l.user_id}` : undefined} />
          ))}
        </Section>
      )}
      {state.logs && limit < Math.min(state.total, 200) && <button type="button" className="sa-btn" onClick={() => setLimit(l => l + SIZE)}>Show more</button>}
    </Page>
  );
}
