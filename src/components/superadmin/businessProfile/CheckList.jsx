'use client';

import { useState } from 'react';
import { Section, Row } from '@/components/superadmin/ui';

const LABELS = { ok: 'OK', weak: 'Weak', missing: 'Missing', unknown: 'Check' };
const FILTERS = [['ok', 'In place'], ['weak', 'Weak'], ['missing', 'Missing'], ['unknown', 'To check by hand']];

/** The four counters are filters: tap one to see only those, tap again for all. */
export default function CheckList({ checks }) {
  const [filter, setFilter] = useState(null);
  const shown = checks.filter(c => !filter || c.status === filter);
  return (
    <>
      <div className="sa-bp-filters">
        {FILTERS.map(([status, label]) => (
          <button key={status} type="button" className="sa-card sa-bp-filter" aria-pressed={filter === status}
            onClick={() => setFilter(f => (f === status ? null : status))}>
            <b>{checks.filter(c => c.status === status).length}</b><span>{label}</span>
          </button>
        ))}
      </div>
      <Section title={filter ? FILTERS.find(([s]) => s === filter)[1] : 'All checks'} empty="Nothing in this group.">
        {shown.map(c => (
          <Row key={c.id} title={c.label}
            sub={<>{c.value}{c.advice && <span className="sa-bp-advice">{c.status === 'unknown' ? 'How to check: ' : 'To do: '}{c.advice}</span>}</>}
            right={<span className={`sa-bp-tag sa-bp-${c.status}`}>{LABELS[c.status]}</span>} />
        ))}
      </Section>
    </>
  );
}
