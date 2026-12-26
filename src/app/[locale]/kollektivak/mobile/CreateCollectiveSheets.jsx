'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { planPrice } from '@/lib/prices';
import { AlertCircle, CheckCircle2, Loader2, X, Zap } from 'lucide-react';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';

/** The "new collective" sheet and the one confirming it was created. */
export default function CreateCollectiveSheets({ isOpen, onClose, onCreate, onCancelled, isPremium, canCreateCollective, premiumSubScheduledCancel }) {
  const t = useTranslations('collectives');
  const locale = useLocale();
  const router = useRouter();
  const [createName, setCreateName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createSuccessSheet, setCreateSuccessSheet] = useState(false);

  // Each opening starts with an empty form.
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) { setCreateName(''); setCreateError(''); }
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!createName.trim()) return;
    setCreating(true); setCreateError('');
    const result = await onCreate(createName.trim()).finally(() => setCreating(false));
    if (!result.ok) {
      if (result.data?.code === 'PREMIUM_REQUIRED') { router.push('/elofizetes'); return; }
      if (result.data?.code === 'SUBSCRIPTION_CANCELLED') {
        onClose();
        onCancelled();
        return;
      }
      setCreateError(result.data?.error || t('createError'));
      return;
    }
    onClose(); setCreateName('');
    setCreateSuccessSheet(true);
  }

  return (
    <>
      {/* ── Create success sheet ── */}
      <Sheet isOpen={createSuccessSheet} onClose={() => setCreateSuccessSheet(false)} footer={
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={() => setCreateSuccessSheet(false)} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <X size={20} />
          </button>
          <button type="button" onClick={() => { setCreateSuccessSheet(false); router.push('/elofizetes'); }} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Zap size={18} /> {t('createSuccessActivateBtn')}
          </button>
        </div>
      }>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '8px 0 4px' }}>
          <div style={{ width: 60, height: 60, borderRadius: 20, background: '#E7F4EC', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CheckCircle2 size={30} color="#16A34A" />
          </div>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, color: '#0E1116', textAlign: 'center', lineHeight: 1.2 }}>
            {t('createSuccess')}
          </span>
        </div>
        <p style={{ fontSize: 15, color: '#5A5F68', lineHeight: 1.6, margin: 0, textAlign: 'center' }}>
          {t('createSuccessMsg')}
        </p>
      </Sheet>

      {/* ── Create sheet ── */}
      <Sheet isOpen={isOpen} onClose={onClose} footer={
        !isPremium ? (
          <>
            <Link href="/elofizetes" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, textDecoration: 'none' }}>
              <Zap size={18} /> {t('premiumActivateBtn')}
            </Link>
            <button type="button" onClick={onClose} style={{ width: '100%', height: 44, border: 0, borderRadius: 22, background: 'none', color: '#8A8F98', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>
              {t('close')}
            </button>
          </>
        ) : premiumSubScheduledCancel ? (
          <>
            <Link href="/elofizetes" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, textDecoration: 'none' }}>
              {t('restorePremiumBtn')}
            </Link>
            <button type="button" onClick={onClose} style={{ width: '100%', height: 44, border: 0, borderRadius: 22, background: 'none', color: '#8A8F98', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>
              {t('close')}
            </button>
          </>
        ) : (
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={onClose} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <X size={20} />
            </button>
            <button type="submit" form="create-collective" disabled={!createName.trim() || creating} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, cursor: creating ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: creating ? 0.7 : 1 }}>
              {creating ? <><Loader2 size={18} className="animate-spin" /> {t('creating')}</> : t('createBtn')}
            </button>
          </div>
        )
      }>
        {canCreateCollective && (
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, color: '#0E1116', lineHeight: 1.1 }}>
            {t('createStep1Title')}
          </span>
        )}
        {!isPremium ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '8px 0' }}>
              <div style={{ width: 60, height: 60, borderRadius: 20, background: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Zap size={28} color="#6F93FF" fill="#6F93FF" />
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#6F93FF' }}>{t('premiumGatePrice', { price: planPrice('premium', locale) })}</div>
            </div>
            <div style={{ background: '#F5F5F7', borderRadius: 16, padding: '14px 16px', fontSize: 14, color: '#3A3F4A', lineHeight: 1.65 }}>
              {t('premiumGateText')}
            </div>
          </>
        ) : premiumSubScheduledCancel ? (
          <>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, color: '#0E1116', lineHeight: 1.1 }}>
              {t('cancelledGateTitle')}
            </span>
            <div style={{ background: '#FFF8EC', border: '1px solid #F5C842', borderRadius: 16, padding: '14px 16px', fontSize: 14, color: '#7A4F00', lineHeight: 1.65 }}>
              {t('cancelledGateMsg')}
            </div>
          </>
        ) : (
          <form id="create-collective" onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {createError && (
              <div style={{ background: '#FDECEC', borderRadius: 14, padding: '10px 14px', fontSize: 14, color: '#B71C1C', display: 'flex', gap: 8 }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /><span>{createError}</span>
              </div>
            )}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('collectiveName')}</span>
              <input maxLength={LIMIT.name} type="text" required autoFocus value={createName} onChange={e => setCreateName(e.target.value)} placeholder="pl. Kovács és Társai"
                style={{ height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 10px 20px -16px rgba(14,17,22,0.4)', width: '100%', boxSizing: 'border-box', outline: 'none' }}
              />
            </label>
          </form>
        )}
      </Sheet>
    </>
  );
}
