'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Loader2, Send } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

/** Approve, mark paid and email an expense to the client (desktop). The API checks every action again. */
export default function InvoiceActions({ invoice, canApprove, canTogglePaid, canSend, clientEmail, onChanged, ownerOnly }) {
  const t = useTranslations('projectDetail');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [sending, setSending] = useState(false);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState(null);

  const pending = invoice.is_approved === false;
  const paid = invoice.invoice_status === 'paid';

  const call = async (key, url, method, body) => {
    setBusy(key); setError(''); setDone('');
    try {
      const res = await apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || t('saveError')); return null; }
      return data;
    } catch {
      setError(t('saveError'));
      return null;
    } finally {
      setBusy('');
    }
  };

  const approve = async () => {
    if (await call('approve', `/api/invoices/${invoice.id}/approve`, 'POST')) {
      setDone(t('approveInvoiceSuccess'));
      await onChanged({ is_approved: true });
    }
  };

  const togglePaid = async () => {
    const invoice_status = paid ? 'unpaid' : 'paid';
    if (await call('paid', `/api/invoices/${invoice.id}`, 'PATCH', { invoice_status })) await onChanged({ invoice_status });
  };

  const send = async (isPreview) => {
    const data = await call(isPreview ? 'preview' : 'send', `/api/invoices/${invoice.id}/send`, 'POST', {
      preview: isPreview, custom_message: message.trim() || undefined, to_email: email.trim() || undefined,
    });
    if (!data) return;
    if (isPreview) { setPreview(data.html); return; }
    setSending(false); setPreview(null); setEmail(''); setMessage('');
    setDone(t('sendSuccessMsg'));
    await onChanged({});
  };

  const spinner = (key) => busy === key && <Loader2 size={16} className="animate-spin" aria-hidden="true" />;

  if (!pending && !canTogglePaid && !canSend) return null;

  return (
    <div className="dk-note" style={{ gap: 10, cursor: 'default' }}>
      <div onClickCapture={ownerOnly} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {pending && <span className="dk-badge">{t('pendingApprovalBadge')}</span>}
        {pending && canApprove && (
          <button type="button" className="dk-btn dk-btn-dark" disabled={!!busy} onClick={approve}>
            {spinner('approve') || <Check size={16} aria-hidden="true" />} {t('approveInvoiceBtn')}
          </button>
        )}
        {!pending && canTogglePaid && (
          <button type="button" className="dk-btn dk-btn-l" disabled={!!busy} aria-pressed={paid} onClick={togglePaid}>
            {spinner('paid') || (paid && <Check size={16} aria-hidden="true" />)} {paid ? t('invoiceStatusPaid') : t('invoiceStatusUnpaid')}
          </button>
        )}
        {!pending && canSend && !sending && (
          <button type="button" className="dk-btn dk-btn-l" onClick={() => { setSending(true); setDone(''); }}>
            <Send size={16} aria-hidden="true" /> {t('sendToClientBtn')}
          </button>
        )}
      </div>

      {sending && !pending && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input type="email" maxLength={LIMIT.email} className="dk-input" value={email} onChange={e => setEmail(e.target.value)} placeholder={clientEmail || 'email@…'} aria-label={t('sendToClientSheet')} />
          <textarea maxLength={LIMIT.long} className="dk-input" value={message} onChange={e => setMessage(e.target.value)} placeholder={t('sendCustomMessagePh')} aria-label={t('sendCustomMessageLabel')} style={{ height: 80, padding: '10px 14px', resize: 'vertical' }} />
          {preview && <iframe title={t('sendEmailPreviewTitle')} sandbox="" srcDoc={preview} style={{ width: '100%', height: 260, border: '1px solid #EDEBE5', borderRadius: 12, background: '#fff' }} />}
          <span className="dk-m">{t('sendBccNote')}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="dk-btn dk-btn-l" disabled={!!busy} onClick={() => send(true)}>{spinner('preview')} {t('sendPreviewBtn')}</button>
            <button type="button" className="dk-btn dk-btn-dark" disabled={!!busy || !(email.trim().includes('@') || (!email.trim() && clientEmail))} onClick={() => send(false)}>
              {spinner('send')} {t('sendDoSendBtn')}
            </button>
          </div>
        </div>
      )}

      {done && <span className="dk-ok" role="status">{done}</span>}
      {error && <span className="dk-error" role="alert">{error}</span>}
    </div>
  );
}
