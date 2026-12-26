'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { formatMoney } from '@/lib/constants';
import { apiFetch } from '@/lib/apiFetch';
import { LIMIT } from '@/lib/textLimits';
import Sheet from '@/components/mobile/Sheet';
import { PROJ_BG } from '../projectDetailShared';
import { CloseBtnDark } from './sheetParts';

/** Send one invoice to the client, with an email preview. */
export default function InvoiceSendSheet({ invoice: inv, client, onClose, onError, onSent }) {
  const t = useTranslations('projectDetail');
  const { userCurrency, refreshSupabaseData } = useApp();
  const [sendCustomMsg, setSendCustomMsg] = useState('');
  const [sendToEmail, setSendToEmail] = useState(client?.email || '');
  const [sendingInvoice, setSendingInvoice] = useState(false);
  const [previewHtml, setPreviewHtml] = useState(null);
  const canSend = !sendingInvoice && (sendToEmail.trim().includes('@') || !!client?.email);

  const handleSendInvoice = async ({ invoiceId, preview = false }) => {
    if (!preview) setSendingInvoice(true);
    try {
      const res = await apiFetch(`/api/invoices/${invoiceId}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preview,
          custom_message: sendCustomMsg.trim() || undefined,
          to_email: sendToEmail.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({}));
        onError(error || t('saveError'));
        return;
      }
      if (preview) {
        const { html } = await res.json();
        setPreviewHtml(html);
        return;
      }
      onSent();
      refreshSupabaseData?.();
      onClose();
    } catch {
      // apiFetch has already told the user
    } finally {
      if (!preview) setSendingInvoice(false);
    }
  };

  return (
    <>
      <Sheet
        onClose={onClose}
        ariaLabel={t('sendToClientSheet')}
        maxHeight="94svh"
        footer={
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => handleSendInvoice({ invoiceId: inv.id, preview: true })}
                style={{ flex: 6, height: 60, border: 0, borderRadius: 30, background: '#DBEAFE', color: '#1D4ED8', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                {t('sendPreviewBtn')}
              </button>
              <button onClick={() => handleSendInvoice({ invoiceId: inv.id })} disabled={!canSend}
                style={{ flex: 6, height: 60, border: 0, borderRadius: 30, background: canSend ? PROJ_BG : '#B9B5AA', color: '#fff', fontSize: 16, fontWeight: 700, cursor: canSend ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                {sendingInvoice ? '…' : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>
                    {t('sendDoSendBtn')}
                  </>
                )}
              </button>
            </div>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#8A8F97', textAlign: 'center' }}>{t('sendBccNote')}</span>
          </div>
        }
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('sendToClientSheet')}</span>
          <CloseBtnDark onClick={onClose} />
        </div>

        {/* Invoice summary chip */}
        <div style={{ background: '#fff', borderRadius: 14, padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 8px 16px -10px rgba(14,17,22,0.25)' }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)', flex: 1, minWidth: 0, lineHeight: 1.4 }}>{inv.description || t('invoiceNumberField')}</span>
          <span style={{ fontSize: 15, fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, color: PROJ_BG, flexShrink: 0, alignSelf: 'flex-start' }}>{formatMoney(Number(inv.value_huf || 0), userCurrency)}</span>
        </div>

        {/* Email input */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('invoiceSendEmailLabel')}</span>
          <input maxLength={LIMIT.email} type="email" autoComplete="email" value={sendToEmail} onChange={e => setSendToEmail(e.target.value)} placeholder="ugyfel@email.hu"
            style={{ width: '100%', boxSizing: 'border-box', height: 52, border: 0, borderRadius: 18, background: '#fff', padding: '0 16px', fontSize: 15, fontWeight: 500, color: 'var(--m-ink)', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 10px 20px -16px rgba(14,17,22,0.4)', outline: 0 }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: '#8A8F97' }}>
            {client?.email ? t('invoiceSendEmailPrefilled') : t('invoiceSendNoEmailHint')}
          </span>
        </label>

        {/* Custom message */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('sendCustomMessageLabel')}</span>
          <textarea maxLength={LIMIT.text} value={sendCustomMsg} onChange={e => setSendCustomMsg(e.target.value)} placeholder={t('sendCustomMessagePh')} rows={4}
            style={{ width: '100%', boxSizing: 'border-box', border: 0, borderRadius: 18, background: '#fff', padding: '14px 16px', fontSize: 15, fontWeight: 500, color: 'var(--m-ink)', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 10px 20px -16px rgba(14,17,22,0.4)', outline: 0, resize: 'none', fontFamily: 'inherit', lineHeight: 1.6 }} />
        </label>

      </Sheet>

      {/* Email preview sheet — stacks on top of send sheet, full screen */}
      {previewHtml && (
        <Sheet onClose={() => setPreviewHtml(null)} ariaLabel={t('sendEmailPreviewTitle')} title={t('sendEmailPreviewTitle')} maxHeight="92svh">
          <div style={{ background: '#fff', borderRadius: 16, overflow: 'hidden', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 8px 16px -10px rgba(14,17,22,0.25)' }}>
            <iframe srcDoc={previewHtml} style={{ width: '100%', height: 840, border: 'none', display: 'block' }} title="email preview" sandbox="allow-same-origin" />
          </div>
        </Sheet>
      )}
    </>
  );
}
