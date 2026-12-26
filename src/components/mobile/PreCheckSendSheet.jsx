'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Sheet from '@/components/mobile/Sheet';
import PreCheckClientSelect from '@/components/PreCheckClientSelect';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

const card  = { background: 'var(--m-card)', borderRadius: 20, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 };
const btn   = { minHeight: 52, border: 0, borderRadius: 26, background: 'var(--m-ink)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' };
const label = { fontSize: 14, fontWeight: 700, color: 'var(--m-ink)' };

export const preCheckLink = (preCheck) => `${window.location.origin}/precheck/${preCheck.token}`;

// Send the client's link again, by e-mail or by copying it
export default function PreCheckSendSheet({ preCheck, onClose }) {
  const t = useTranslations('preCheck');
  const tc = useTranslations('common');
  const [email, setEmail] = useState(preCheck.contact_email || '');
  const [clientId, setClientId] = useState('');
  const [state, setState] = useState('idle'); // idle | sending | sent
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    setState('sending');
    setError('');
    const res = await apiFetch('/api/pre-checks/send-email', { quiet: true,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: preCheck.id, link: preCheckLink(preCheck), email: email.trim(), clientId: clientId || undefined }),
    }).catch(() => null);
    if (!res?.ok) {
      const body = await res?.json().catch(() => ({}));
      setError(body?.error || tc('genericError'));
      setState('idle');
      return;
    }
    setState('sent');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(preCheckLink(preCheck));
      setCopied(true);
    } catch {
      setError(tc('genericError'));
    }
  };

  return (
    <Sheet isOpen onClose={onClose} title={t('resendTitle')}>
      <div style={card}>
        <span style={label}>{t('sendEmailLabel')}</span>
        {state === 'sent' ? (
          <span role="status" style={label}>✓ {t('emailSent')} · {email.trim()}</span>
        ) : (
          <>
            <PreCheckClientSelect collectiveId={preCheck.collective_id} value={clientId} onChoose={c => { setClientId(c?.id || ''); if (c) setEmail(c.email); }}
              style={{ height: 52, boxSizing: 'border-box', width: '100%', border: '1.5px solid var(--m-line)', borderRadius: 14, background: 'var(--m-card)', padding: '0 14px', fontSize: 16, color: 'var(--m-ink)' }} />
            <input maxLength={LIMIT.email}
              type="email" inputMode="email" value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder={t('contactEmailPlaceholder')}
              aria-label={t('contactEmailLabel')}
              style={{ height: 52, boxSizing: 'border-box', width: '100%', border: '1.5px solid var(--m-line)', borderRadius: 14, background: 'var(--m-card)', padding: '0 14px', fontSize: 16, color: 'var(--m-ink)' }}
            />
            <button type="button" style={{ ...btn, opacity: email.trim() ? 1 : 0.4 }} disabled={!email.trim() || state === 'sending'} onClick={send}>
              {state === 'sending' ? t('sendingLabel') : t('sendBtn')}
            </button>
          </>
        )}
      </div>
      <div style={card}>
        <span style={label}>SMS / Viber / WhatsApp</span>
        <button type="button" style={btn} onClick={copy}>
          {copied ? `✓ ${t('sendLinkCopied')}` : t('sendCopyLink')}
        </button>
      </div>
      {error && <span role="alert" style={{ ...label, color: 'var(--m-danger)' }}>{error}</span>}
    </Sheet>
  );
}
