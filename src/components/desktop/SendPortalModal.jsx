'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Modal from '@/components/Modal';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

// Email the client portal link. Mount it only while open, so the address starts fresh.
export default function SendPortalModal({ client, onClose }) {
  const t = useTranslations('clients');
  const tc = useTranslations('common');
  const [email, setEmail] = useState(client.email || '');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const send = async (e) => {
    e.preventDefault();
    if (!email.trim()) { setError(t('sendPortalEmailRequired')); return; }
    setSending(true);
    setError('');
    try {
      const res = await apiFetch(`/api/clients/${client.id}/send-portal`, { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) {
        const { error: message } = await res.json().catch(() => ({}));
        setError(message || tc('error'));
        return;
      }
      setSent(true);
    } catch {
      setError(tc('error'));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={t('sendPortalSheetTitle')} maxWidth="440px">
      <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="dk-m">{t('sendPortalEmailLabel')}</span>
          <input maxLength={LIMIT.email} type="email" className="dk-input" autoFocus value={email}
            onChange={e => { setEmail(e.target.value); setError(''); setSent(false); }} />
        </label>
        {error && <span className="dk-error" role="alert">{error}</span>}
        {sent && <span className="dk-ok" role="status">{t('sendPortalSuccess')}</span>}
        <button type="submit" className="dk-btn dk-btn-dark" disabled={sending || sent} style={{ justifyContent: 'center' }}>
          {sending ? t('sendPortalSending') : t('sendPortalSendBtn')}
        </button>
      </form>
    </Modal>
  );
}
