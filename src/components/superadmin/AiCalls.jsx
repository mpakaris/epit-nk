'use client';

import Link from 'next/link';
import { useState } from 'react';
import Modal from '@/components/Modal';
import { Loading, Section, Row, useLoad, dateTime } from './ui';
import { aiCallLabel } from '@/lib/aiCallLabels';

const SIZE = 20;
const MAX = 500;
const cost = (micro) => `$${(micro / 1_000_000).toFixed(4)}`;
const amount = (c) => (c.seconds ? `${Math.round(c.seconds)} s of audio` : `${c.tokensIn || 0} tokens in, ${c.tokensOut || 0} out`);

function Call({ call, showUser, onClose }) {
  return (
    <Modal isOpen onClose={onClose} title={aiCallLabel(call.type)}>
      <div className="sa-form">
        <p className="sa-muted">{[call.user, call.document, dateTime(call.at), call.model, amount(call), cost(call.micro), call.source === 'web' ? 'App' : 'WhatsApp'].filter(Boolean).join(' · ')}</p>
        {call.prompt && <><b>Sent to the AI</b><pre className="sa-pre">{call.prompt}</pre></>}
        {call.response && <><b>Answer</b><pre className="sa-pre">{call.response}</pre></>}
        {showUser && call.userId && <Link className="sa-btn" href={`/superadmin/users/${call.userId}`}>Open user</Link>}
      </div>
    </Modal>
  );
}

/** This month's AI calls, newest first: who, what for, when and the cost. One user's with `userId`. */
export default function AiCalls({ userId, title = 'AI calls this month' }) {
  const [limit, setLimit] = useState(SIZE);
  const [open, setOpen] = useState(null);
  const { data, error, reload } = useLoad(`/api/superadmin/ai-calls?${new URLSearchParams({ limit, ...(userId && { user: userId }) })}`);
  // Keeps the rows on screen while a longer list loads
  const [shown, setShown] = useState(null);
  if (data && data !== shown) setShown(data);
  const list = data || shown;

  if (!list) return <Loading error={error} retry={reload} />;
  return (
    <div>
      <Section title={`${title} (${list.total})`} empty="No AI calls.">
        {list.calls.map(c => (
          <Row key={c.id} onClick={() => setOpen(c)}
            title={userId ? aiCallLabel(c.type) : c.user}
            sub={[!userId && aiCallLabel(c.type), c.document, dateTime(c.at), c.model].filter(Boolean).join(' · ')}
            right={cost(c.micro)} />
        ))}
      </Section>
      {list.total > limit && limit < MAX && <button type="button" className="sa-btn" onClick={() => setLimit(l => l + SIZE)}>Show more</button>}
      {open && <Call call={open} showUser={!userId} onClose={() => setOpen(null)} />}
    </div>
  );
}
