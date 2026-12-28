'use client';

import { useState } from 'react';
import { fetchJson } from '@/lib/api';
import { ConfirmModal } from '@/components/Modal';

export default function ClientDates({ id, client, onSaved }) {
  const [since, setSince] = useState(client?.since || '');
  const [until, setUntil] = useState(client?.until || '');
  const [state, setState] = useState({ busy: false, error: null });

  const [removing, setRemoving] = useState(false);

  const send = async (body) => {
    setState({ busy: true, error: null });
    try {
      await fetchJson(`/api/superadmin/business-profile/${id}/client`, { method: 'PUT', body, quiet: true });
      setState({ busy: false, error: null });
      onSaved();
    } catch (err) {
      setState({ busy: false, error: err.message || 'Could not save.' });
    }
  };

  const save = (e) => { e.preventDefault(); send({ since, until }); };

  return (
    <form className="sa-card sa-form sa-bp-form" onSubmit={save}>
      <label>Client since<input type="date" className="sa-input" value={since} required maxLength={10} onChange={(e) => setSince(e.target.value)} /></label>
      <label>Until (empty while still a client)<input type="date" className="sa-input" value={until} min={since} maxLength={10} onChange={(e) => setUntil(e.target.value)} /></label>
      {state.error && <p className="sa-error" role="alert">{state.error}</p>}
      <button type="submit" className="sa-btn" disabled={state.busy}>{state.busy ? 'Saving…' : 'Save client dates'}</button>
      {client && <button type="button" className="sa-btn sa-btn-danger" disabled={state.busy} onClick={() => setRemoving(true)}>Remove client dates</button>}
      <ConfirmModal isOpen={removing} onClose={() => setRemoving(false)} title="Remove client dates?"
        message="Their checks older than a year will then be erased, including the starting point." confirmLabel="Remove"
        onConfirm={async () => { await send({ since: null }); setRemoving(false); }} />
    </form>
  );
}
