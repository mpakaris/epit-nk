'use client';

import { useState } from 'react';
import { Page, Loading, Section, Row, Chips, useLoad, dateTime } from '@/components/superadmin/ui';
import { KIND, runSummary, runVersion } from '@/components/superadmin/testRunText';

export default function Tests() {
  const { data, error, reload } = useLoad('/api/superadmin/tests');
  const [kind, setKind] = useState('');
  return (
    <Page title="Tests" sub="Run before every release and once a month. Runs are kept for six months." back={{ href: '/superadmin/more', label: 'More' }}>
      {!data ? <Loading error={error} retry={reload} /> : (
        <>
          {data.due.map(d => <div key={d.kind} className="sa-alert"><span>{KIND[d.kind]} due: {d.reason}.</span></div>)}
          <Chips options={[['', 'All'], ['e2e', KIND.e2e], ['unit', KIND.unit]]} value={kind} onChange={setKind} />
          <Section empty="No test runs recorded.">
            {data.runs.filter(r => !kind || r.kind === kind).map(r => (
              <Row key={r.id} tone={r.totals.fail || r.totals.blocked ? 'bad' : undefined}
                title={`#${r.number} · ${KIND[r.kind]} · ${dateTime(r.run_at)}`}
                sub={[runSummary(r.totals), runVersion(r)].join(' — ')}
                right={`${r.totals.pass}/${r.totals.total}`} href={`/superadmin/tests/${r.id}`} />
            ))}
          </Section>
          <Section title="Record a run">
            <Row title="npm run test:record" sub="Runs the unit tests and saves the result" />
            <Row title="npm run test:record -- e2e results.json" sub="Saves an end-to-end run (docs/testing/README.md)" />
          </Section>
        </>
      )}
    </Page>
  );
}
