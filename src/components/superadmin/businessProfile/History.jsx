'use client';

import { useState } from 'react';
import { ConfirmModal } from '@/components/Modal';
import { Section, Row, Loading, useLoad, dateTime } from '@/components/superadmin/ui';
import { fetchJson } from '@/lib/api';
import ClientDates from './ClientDates';
import Journey from './Journey';

const summary = (changes) => (changes === null ? 'First check' : changes.length ? changes.map(c => <span key={c} className="sa-bp-advice">{c}</span>) : 'No visible change');

/** Everything over time for one business: client dates, before/with/after, and each saved check. */
export default function History({ id, onOpen, onDeleted }) {
  const { data, error, reload } = useLoad(`/api/superadmin/business-profile/${id}/history`);
  const [deleting, setDeleting] = useState(false);
  if (!data) return <Loading error={error} retry={reload} />;

  const remove = async () => {
    await fetchJson(`/api/superadmin/business-profile/${id}`, { method: 'DELETE' });
    setDeleting(false);
    onDeleted();
  };

  return (
    <>
      {data.hasProfile && <ClientDates key={`${data.client?.since}-${data.client?.until}`} id={id} client={data.client} onSaved={reload} />}
      {data.journey && <Journey journey={data.journey} />}
      {data.history.length > 1 && (
        <Section title="History">
          {data.history.map(h => (
            <Row key={h.id} title={dateTime(h.createdAt)} sub={summary(h.changes)} active={h.id === id} onClick={() => onOpen(h.id)}
              right={h.score === null ? '–' : <>{h.score} / 10<br />{h.points} pts checked</>} />
          ))}
        </Section>
      )}
      <button type="button" className="sa-btn sa-btn-danger" onClick={() => setDeleting(true)}>Delete this saved check</button>
      <ConfirmModal isOpen={deleting} onClose={() => setDeleting(false)} title="Delete this saved check?"
        message="It is erased for good after 30 days." confirmLabel="Delete" onConfirm={remove} />
    </>
  );
}
