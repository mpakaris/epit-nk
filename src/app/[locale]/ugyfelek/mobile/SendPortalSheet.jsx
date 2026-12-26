'use client';

import { useState } from 'react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { CLIENTS_BG } from './clientStyles';

export function SendPortalSheet({ client, portalUrl, onClose, t }) {
  const [email, setEmail] = useState(client.email || '');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSend = async () => {
    if (!email.trim()) { setError(t('sendPortalEmailRequired')); return; }
    setSending(true); setError('');
    try {
      const res = await apiFetch(`/api/clients/${client.id}/send-portal`, { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || t('createError')); }
      setSent(true);
      setTimeout(onClose, 1600);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button onClick={onClose} aria-label={t('close')} style={{ position: 'fixed', inset: 0, zIndex: 59, background: 'rgba(0,0,0,0.5)', border: 0, cursor: 'default' }} />
      <div role="dialog" aria-label={t('sendPortalSheetTitle')} style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 60, borderRadius: '28px 28px 0 0', background: '#EFEDE6', padding: '12px 16px calc(env(safe-area-inset-bottom, 0px) + 24px)', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span aria-hidden style={{ width: 36, height: 4, borderRadius: 2, background: 'rgba(0,0,0,0.15)', margin: '0 auto', display: 'block' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--m-ink)' }}>{t('sendPortalSheetTitle')}</span>
          <button onClick={onClose} aria-label={t('close')} style={{ width: 36, height: 36, borderRadius: 10, border: 0, background: '#E5E0D8', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#5A5F68' }}>{t('sendPortalEmailLabel')}</label>
          <input maxLength={LIMIT.email}
            type="email"
            value={email}
            onChange={e => { setEmail(e.target.value); setError(''); }}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            autoFocus
            style={{ height: 48, borderRadius: 14, border: `1.5px solid ${error ? '#B71C1C' : '#E0DAD0'}`, background: '#fff', color: 'var(--m-ink)', padding: '0 14px', fontSize: 15, fontFamily: 'inherit', outline: 'none' }}
          />
          {error && <span style={{ fontSize: 13, color: '#B71C1C', fontWeight: 600 }}>{error}</span>}
        </div>

        <button
          onClick={handleSend}
          disabled={sending || sent}
          style={{ height: 56, border: 0, borderRadius: 28, background: sent ? '#14532D' : CLIENTS_BG, color: '#fff', fontSize: 17, fontWeight: 700, cursor: sending || sent ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, transition: 'background .2s' }}
        >
          {sent ? (
            <><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden><path d="M5 12l5 5 9-10" /></svg>{t('sendPortalSuccess')}</>
          ) : sending ? t('sendPortalSending') : (
            <><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M4 12l16-8-6 16-3-6z" /></svg>{t('sendPortalSendBtn')}</>
          )}
        </button>
      </div>
    </>
  );
}
