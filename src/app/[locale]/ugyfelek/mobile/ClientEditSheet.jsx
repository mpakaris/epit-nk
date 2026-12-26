'use client';

import { useState } from 'react';
import { AlertModal } from '@/components/Modal';
import { LIMIT } from '@/lib/textLimits';
import { CLIENTS_BG } from './clientStyles';

export const FIELD_INPUT = {
  width: '100%', boxSizing: 'border-box', height: 48, borderRadius: 14,
  border: 'none', background: '#fff', color: 'var(--m-ink)',
  padding: '0 14px', fontSize: 15, fontFamily: 'inherit', outline: 'none',
  boxShadow: 'inset 0 1px 0 #fff, 0 10px 24px -8px rgba(0,0,0,0.12), 0 2px 6px -1px rgba(0,0,0,0.07)',
};

export function EField({ label, children, style }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, ...style }}>
      <label style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#5A5F68' }}>
        {label}
      </label>
      {children}
    </div>
  );
}

export function EditSheet({ client, onSave, onClose, t }) {
  const [name, setName]           = useState(client.name || '');
  const [company, setCompany]     = useState(client.company_name || '');
  const [taxNum, setTaxNum]       = useState(client.tax_number || '');
  const [address, setAddress]     = useState(client.address || '');
  const [phone, setPhone]         = useState(client.phone || '');
  const [email, setEmail]         = useState(client.email || '');
  const [discount, setDiscount]   = useState(String(client.discount_percent ?? 0));
  const [notes, setNotes]         = useState(client.notes || '');
  const [gdpr, setGdpr]           = useState(!!client.gdpr_consented_at);
  const [submitting, setSubmitting] = useState(false);
  const [alertModal, setAlertModal] = useState(null);

  const canSubmit = name.trim() && gdpr && !submitting;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await onSave({
        name: name.trim(),
        company_name: company.trim() || null,
        tax_number: taxNum.trim() || null,
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        notes: notes.trim(),
        discount_percent: parseFloat(discount) || 0,
      });
      onClose();
    } catch (err) {
      setAlertModal({ message: err.message || t('createError') });
      setSubmitting(false);
    }
  };

  return (
    <>
      <button onClick={onClose} aria-label={t('close')} style={{ position: 'fixed', inset: 0, zIndex: 59, background: 'rgba(0,0,0,0.5)', border: 0, cursor: 'default' }} />
      <div role="dialog" aria-label={t('editClient')} style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 60, maxHeight: '94dvh', borderRadius: '28px 28px 0 0', background: '#F5F5F5', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ padding: '12px 16px 10px', flexShrink: 0, borderBottom: '1px solid rgba(0,0,0,0.07)' }}>
          <span aria-hidden style={{ width: 36, height: 4, borderRadius: 2, background: 'rgba(0,0,0,0.15)', margin: '0 auto 12px', display: 'block' }} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--m-ink)' }}>{t('editClient')}</span>
            <button onClick={onClose} aria-label={t('close')} style={{ width: 36, height: 36, borderRadius: 10, border: 0, background: '#E8E8E8', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>
        </div>

        {/* Scrollable fields */}
        <div style={{ overflowY: 'auto', flex: 1, padding: '14px 14px 110px' }}>
          <EField label={t('contactName')}>
            <input maxLength={LIMIT.name} type="text" value={name} onChange={e => setName(e.target.value)} placeholder={t('namePlaceholder')} autoFocus style={FIELD_INPUT} />
          </EField>

          <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
            <EField label={t('companyName')} style={{ flex: 1 }}>
              <input maxLength={LIMIT.name} type="text" value={company} onChange={e => setCompany(e.target.value)} placeholder={t('companyPlaceholder')} style={FIELD_INPUT} />
            </EField>
            <EField label={t('taxNumber')} style={{ flex: 1 }}>
              <input maxLength={LIMIT.code} type="text" value={taxNum} onChange={e => setTaxNum(e.target.value)} placeholder={t('taxNumberPlaceholder')} style={FIELD_INPUT} />
            </EField>
          </div>

          <EField label={t('address')} style={{ marginTop: 10 }}>
            <input maxLength={LIMIT.address} type="text" value={address} onChange={e => setAddress(e.target.value)} placeholder={t('addressPlaceholder')} style={FIELD_INPUT} />
          </EField>

          <EField label={t('phone')} style={{ marginTop: 10 }}>
            <input maxLength={LIMIT.phone} type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder={t('phonePlaceholder')} style={FIELD_INPUT} />
          </EField>
          <EField label={t('email')} style={{ marginTop: 10 }}>
            <input maxLength={LIMIT.email} type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={t('emailPlaceholder')} style={FIELD_INPUT} />
          </EField>

          <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
            <EField label={t('discount')} style={{ flex: 1 }}>
              <input type="number" min="0" max="100" step="0.5" value={discount} onChange={e => setDiscount(e.target.value)} style={FIELD_INPUT} />
            </EField>
            <div style={{ flex: 1 }} />
          </div>

          <EField label={t('notes')} style={{ marginTop: 10 }}>
            <textarea maxLength={LIMIT.text} value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder={t('notesPlaceholder')} style={{ ...FIELD_INPUT, height: 'auto', paddingTop: 12, paddingBottom: 12, resize: 'none' }} />
          </EField>

          {/* GDPR */}
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: 16, marginTop: 12, background: gdpr ? '#E7F4EC' : '#fff', border: `1.5px solid ${gdpr ? '#86efac' : '#E0DAD0'}`, cursor: 'pointer' }}>
            <input type="checkbox" checked={gdpr} onChange={e => setGdpr(e.target.checked)} style={{ marginTop: 2, flexShrink: 0, accentColor: CLIENTS_BG, width: 18, height: 18 }} />
            <span style={{ fontSize: 14, color: 'var(--m-ink)', lineHeight: 1.45 }}>
              {t('gdprConfirmText')} <span style={{ color: '#B71C1C', fontWeight: 700 }}>*</span>
            </span>
          </label>

        </div>

        {/* Sticky save */}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '14px 14px calc(env(safe-area-inset-bottom, 0px) + 14px)', background: 'linear-gradient(to top, #F5F5F5 70%, transparent)', flexShrink: 0 }}>
          <button onClick={handleSubmit} disabled={!canSubmit} style={{ width: '100%', height: 56, border: 0, borderRadius: 28, background: canSubmit ? CLIENTS_BG : '#C0BAB4', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSubmit ? 'pointer' : 'default', transition: 'background .15s' }}>
            {submitting ? t('modifying') : t('modify')}
          </button>
        </div>

        <AlertModal isOpen={!!alertModal} onClose={() => setAlertModal(null)} message={alertModal?.message} />
      </div>
    </>
  );
}
