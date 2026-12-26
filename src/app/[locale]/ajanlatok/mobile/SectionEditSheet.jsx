'use client';

import { useState } from 'react';
import Sheet from '@/components/mobile/Sheet';
import { apiFetch } from '@/lib/apiFetch';

// ─── SectionEditSheet ─────────────────────────────────────────────────────────
export function SectionEditSheet({ isNew, initial, quoteId, readOnly = false, onSave, onClose, t }) {
  const [name,    setName]    = useState(() => initial?.name         || '');
  const [widthM,  setWidthM]  = useState(() => initial?.width_m  != null ? String(initial.width_m)  : '');
  const [lengthM, setLengthM] = useState(() => initial?.length_m != null ? String(initial.length_m) : '');
  const [heightM, setHeightM] = useState(() => initial?.height_m != null ? String(initial.height_m) : '');
  const [windows, setWindows] = useState(() => initial?.window_count != null ? String(initial.window_count) : '0');
  const [doors,   setDoors]   = useState(() => initial?.door_count   != null ? String(initial.door_count)   : '0');
  const [saving,  setSaving]  = useState(false);
  const [err,     setErr]     = useState('');

  const canSave = !saving && name.trim();

  const FLD = { width: '100%', boxSizing: 'border-box', height: 52, border: 0, borderRadius: 18, background: '#fff', padding: '0 14px', fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 8px 16px -12px rgba(14,17,22,0.4)', outline: 0 };
  const LBL = { fontSize: 13, fontWeight: 700, color: 'var(--m-ink)', display: 'block', marginBottom: 4 };

  const handleSave = async () => {
    if (!name.trim()) { setErr(t('sectionNameRequired')); return; }
    setSaving(true);
    try {
    setErr('');
    const payload = {
      name: name.trim(),
      width_m:      widthM  !== '' ? Number(widthM)  : null,
      length_m:     lengthM !== '' ? Number(lengthM) : null,
      height_m:     heightM !== '' ? Number(heightM) : null,
      window_count: parseInt(windows) || 0,
      door_count:   parseInt(doors)   || 0,
    };
    try {
      const url = isNew
        ? `/api/quotes/${quoteId}/sections`
        : `/api/quotes/${quoteId}/sections/${initial.id}`;
      const res = await apiFetch(url, {
        method: isNew ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setErr(d.error || t('sectionSaveError'));
        setSaving(false);
        return;
      }
      await onSave();
    } catch {
      setErr(t('sectionSaveError'));
      setSaving(false);
    }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      onClose={onClose}
      ariaLabel={isNew ? t('sectionNewTitle') : t('offerEditSection')}
      maxHeight="96svh"
      footer={!readOnly ? (
        <button onClick={handleSave} disabled={!canSave} style={{ display: 'block', width: '100%', height: 60, border: 0, borderRadius: 30, background: canSave ? 'var(--m-offer, #6D3FD1)' : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSave ? 'pointer' : 'default' }}>
          {saving ? '…' : t('actionSave')}
        </button>
      ) : undefined}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>
          {isNew ? t('sectionNewTitle') : t('offerEditSection')}
        </span>
        <button onClick={onClose} aria-label={t('close')} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>
      {err && <span style={{ fontSize: 13, fontWeight: 700, color: '#B71C1C', padding: '0 2px' }}>{err}</span>}
      <label style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={LBL}>{t('sectionNameLabel')}</span>
        <input autoFocus type="text" value={name} onChange={readOnly ? undefined : e => setName(e.target.value)} readOnly={readOnly} placeholder={t('sectionNamePh')} style={{ ...FLD, opacity: readOnly ? 0.6 : 1 }} />
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={LBL}>{t('sectionWidthLabel')}</span>
          <input type="number" inputMode="decimal" min="0" value={widthM} onChange={readOnly ? undefined : e => setWidthM(e.target.value)} readOnly={readOnly} placeholder="0" style={{ ...FLD, opacity: readOnly ? 0.6 : 1 }} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={LBL}>{t('sectionLengthLabel')}</span>
          <input type="number" inputMode="decimal" min="0" value={lengthM} onChange={readOnly ? undefined : e => setLengthM(e.target.value)} readOnly={readOnly} placeholder="0" style={{ ...FLD, opacity: readOnly ? 0.6 : 1 }} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={LBL}>{t('sectionHeightLabel')}</span>
          <input type="number" inputMode="decimal" min="0" value={heightM} onChange={readOnly ? undefined : e => setHeightM(e.target.value)} readOnly={readOnly} placeholder="0" style={{ ...FLD, opacity: readOnly ? 0.6 : 1 }} />
        </label>
        <div />
        <label style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={LBL}>{t('sectionWindowsLabel')}</span>
          <input type="number" inputMode="numeric" min="0" value={windows} onChange={readOnly ? undefined : e => setWindows(e.target.value)} readOnly={readOnly} placeholder="0" style={{ ...FLD, opacity: readOnly ? 0.6 : 1 }} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={LBL}>{t('sectionDoorsLabel')}</span>
          <input type="number" inputMode="numeric" min="0" value={doors} onChange={readOnly ? undefined : e => setDoors(e.target.value)} readOnly={readOnly} placeholder="0" style={{ ...FLD, opacity: readOnly ? 0.6 : 1 }} />
        </label>
      </div>
    </Sheet>
  );
}
