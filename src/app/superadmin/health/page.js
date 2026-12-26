'use client';

import { useState } from 'react';
import { ConfirmModal } from '@/components/Modal';
import { apiFetch } from '@/lib/apiFetch';
import { Page, Section, Row } from '@/components/superadmin/ui';

const CHECKS = [
  ['smtp', 'Email connection', 'Checks the mail server', '/api/superadmin/email/ping'],
  ['whatsapp', 'WhatsApp', 'Sends a test message', '/api/superadmin/wa-test'],
  ['deletions', 'Run due account deletions', 'Deletes accounts whose waiting period has ended', '/api/superadmin/execute-deletions'],
];

export default function Health() {
  const [results, setResults] = useState({});
  const [confirming, setConfirming] = useState(null);

  const run = async ([key, , , url]) => {
    setResults(r => ({ ...r, [key]: 'Running…' }));
    let text;
    try {
      const res = await apiFetch(url, { method: 'POST', quiet: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(key === 'deletions' ? { allDue: true } : {}) });
      const body = await res.json().catch(() => ({}));
      text = !res.ok || body.ok === false || body.error ? `Failed: ${body.error || res.status}` : body.deleted !== undefined ? `${body.deleted} deleted` : 'OK';
    } catch (err) {
      text = `Failed: ${err.message}`;
    }
    setResults(r => ({ ...r, [key]: text }));
  };

  return (
    <Page title="Health and jobs" back={{ href: '/superadmin/more', label: 'More' }}>
      <Section>
        {CHECKS.map(check => (
          <Row key={check[0]} title={check[1]} sub={results[check[0]] || check[2]} right="Run"
            tone={results[check[0]]?.startsWith('Failed') ? 'bad' : undefined}
            onClick={() => (check[0] === 'deletions' ? setConfirming(check) : run(check))} />
        ))}
      </Section>
      <ConfirmModal isOpen={!!confirming} onClose={() => setConfirming(null)} title="Delete due accounts?"
        message="Every account whose waiting period has ended is deleted. This cannot be undone." confirmLabel="Delete them"
        onConfirm={() => { const check = confirming; setConfirming(null); run(check); }} />
    </Page>
  );
}
