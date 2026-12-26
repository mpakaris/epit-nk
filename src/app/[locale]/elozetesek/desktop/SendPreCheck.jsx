'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link2, Loader2, Send } from 'lucide-react';
import { preCheckUrl } from '@/lib/preCheckQuestions';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

/** Email the questionnaire link, or copy it for a text message (desktop). */
export default function SendPreCheck({ preCheck }) {
  const t = useTranslations('preCheck');
  const tc = useTranslations('common');
  const [email, setEmail] = useState(preCheck.contact_email || '');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const send = async (event) => {
    event.preventDefault();
    setBusy(true); setError(''); setSent(false);
    try {
      const res = await apiFetch('/api/pre-checks/send-email', { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: preCheck.id, link: preCheckUrl(preCheck), email: email.trim() }),
      });
      if (res.ok) setSent(true);
      else setError((await res.json().catch(() => ({}))).error || tc('genericError'));
    } catch {
      setError(tc('genericError'));
    }
    setBusy(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(preCheckUrl(preCheck));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { /* clipboard blocked: nothing was copied, so nothing is claimed */ }
  };

  return (
    <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <b style={{ fontSize: 13 }}>{t('sendEmailLabel')}</b>
        <input type="email" required maxLength={LIMIT.email} className="dk-input" value={email} onChange={e => setEmail(e.target.value)} placeholder={t('contactEmailPlaceholder')} />
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="submit" className="dk-btn dk-btn-dark" disabled={busy || !email.trim()}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />} {t('sendBtn')}
        </button>
        <button type="button" className="dk-btn dk-btn-l" onClick={copy}>
          <Link2 size={16} aria-hidden="true" /> {copied ? t('sendLinkCopied') : t('sendCopyLink')}
        </button>
      </div>
      {sent && <span className="dk-ok" role="status">{t('emailSent')}</span>}
      {error && <span className="dk-error" role="alert">{error}</span>}
    </form>
  );
}
