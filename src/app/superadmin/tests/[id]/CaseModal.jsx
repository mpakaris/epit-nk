'use client';

import Modal from '@/components/Modal';
import { Loading, Row, Section, useLoad, date } from '@/components/superadmin/ui';
import { STATUS } from '@/components/superadmin/testRunText';

/** One case: what it expects, this run's note, and its result in every recorded run. */
export default function CaseModal({ result, kind, onClose }) {
  const { data, error, reload } = useLoad(`/api/superadmin/tests/case?${new URLSearchParams({ kind, case: result.case_id })}`);
  return (
    <Modal isOpen onClose={onClose} title={result.title}>
      <div className="sa-form">
        <p className="sa-muted">{result.case_id}</p>
        {result.expected && <p>Expected: {result.expected}</p>}
        {result.note && <pre className="sa-pre">{result.note}</pre>}
        {!data ? <Loading error={error} retry={reload} /> : (
          <Section title="History">
            {data.history.map(h => (
              <Row key={h.run.id} tone={h.status === 'fail' || h.status === 'blocked' ? 'bad' : undefined}
                title={`#${h.run.number} · ${date(h.run.run_at)}`} sub={[h.run.commit_sha, h.run.environment].filter(Boolean).join(' · ')}
                right={STATUS[h.status]} href={`/superadmin/tests/${h.run.id}`} />
            ))}
          </Section>
        )}
      </div>
    </Modal>
  );
}
