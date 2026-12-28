'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { LIMIT } from '@/lib/textLimits';
import { Page, Loading, Section, Row, Stats, Chips, useLoad, dateTime } from '@/components/superadmin/ui';
import { KIND, STATUS, runVersion } from '@/components/superadmin/testRunText';
import CaseModal from './CaseModal';

const SHOWN = 100;
const CHANGES = [['broke', 'Newly broken'], ['fixed', 'Fixed'], ['added', 'New cases'], ['gone', 'Removed cases']];
const open = r => r.status !== 'pass' && r.status !== 'skipped';

export default function TestRun() {
  const { id } = useParams();
  const { data, error, reload } = useLoad(`/api/superadmin/tests/${id}`);
  const [filter, setFilter] = useState('open');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(SHOWN);
  const [picked, setPicked] = useState(null);
  const back = { href: '/superadmin/tests', label: 'Tests' };
  if (!data) return <Page title="Test run" back={back}><Loading error={error} retry={reload} /></Page>;

  const { run, results, previous, changes } = data;
  const q = search.trim().toLowerCase();
  const list = results.filter(r => (filter === 'all' || (filter === 'open' ? open(r) : r.status === filter))
    && (!q || `${r.case_id} ${r.title} ${r.area}`.toLowerCase().includes(q)));
  const areas = [...new Set(list.slice(0, limit).map(r => r.area))];
  const line = r => (
    <Row key={r.case_id} tone={r.status === 'fail' || r.status === 'blocked' ? 'bad' : undefined} onClick={() => setPicked(r)}
      title={r.title} sub={[run.kind === 'e2e' && r.case_id, r.note?.slice(0, 120) || r.expected].filter(Boolean).join(' · ')}
      right={STATUS[r.status]} />
  );

  return (
    <Page title={`Run #${run.number} · ${KIND[run.kind]}`} sub={`${dateTime(run.run_at)} · ${runVersion(run)}`} back={back}>
      {run.note && <p className="sa-muted">{run.note}</p>}
      <Stats items={[[run.totals.pass, 'Pass'], [run.totals.fail, 'Fail'], [run.totals.todo, 'Not run'], [run.totals.total, 'Cases']]} />
      {!previous ? <p className="sa-muted">The first recorded run: nothing to compare with.</p> : (
        <>
          <p className="sa-muted">Compared with run #{previous.number} of {dateTime(previous.run_at)}.</p>
          {CHANGES.filter(([key]) => changes[key].length).map(([key, title]) => (
            <Section key={key} title={`${title} (${changes[key].length})`}>{changes[key].slice(0, SHOWN).map(line)}</Section>
          ))}
          {!CHANGES.some(([key]) => changes[key].length) && <p className="sa-muted">Nothing broke and nothing was fixed.</p>}
        </>
      )}
      <Chips value={filter} onChange={v => { setFilter(v); setLimit(SHOWN); }}
        options={[['open', 'Open'], ['all', 'All'], ...Object.entries(STATUS)]} />
      <input className="sa-input" type="search" maxLength={LIMIT.search} value={search} onChange={e => setSearch(e.target.value)} placeholder="Case, title or area" aria-label="Search cases" />
      {!list.length && <p className="sa-muted">No cases match.</p>}
      {areas.map(area => <Section key={area} title={area}>{list.slice(0, limit).filter(r => r.area === area).map(line)}</Section>)}
      {list.length > limit && <button type="button" className="sa-btn" onClick={() => setLimit(l => l + SHOWN)}>Show more ({list.length - limit})</button>}
      {picked && <CaseModal result={picked} kind={run.kind} onClose={() => setPicked(null)} />}
    </Page>
  );
}
