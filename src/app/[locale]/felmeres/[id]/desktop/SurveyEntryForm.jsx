'use client';

import { useState, useRef, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { useReadOnlyUpgrade } from '@/hooks/useReadOnlyUpgrade';
import { Loader2, AlertCircle } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';

// ── SectionDimensionsContent ──────────────────────────────────────────────────
export function SectionDimensionsContent({ entry, surveyId, canEdit }) {
  const t  = useTranslations('surveyDetail');
  const td = useTranslations('surveys');
  const { updateSurveyEntry } = useApp();
  const [localLength,  setLocalLength]  = useState(entry.length_m     != null ? String(entry.length_m)     : '');
  const [localWidth,   setLocalWidth]   = useState(entry.width_m      != null ? String(entry.width_m)      : '');
  const [localHeight,  setLocalHeight]  = useState(entry.height_m     != null ? String(entry.height_m)     : '');
  const [localWindows, setLocalWindows] = useState(entry.window_count != null ? String(entry.window_count) : '');
  const [localDoors,   setLocalDoors]   = useState(entry.door_count   != null ? String(entry.door_count)   : '');
  const valuesRef = useRef({});
  valuesRef.current = { localLength, localWidth, localHeight, localWindows, localDoors };
  const handleBlur = useCallback(async () => {
    if (!canEdit) return;
    const v = valuesRef.current;
    try {
      await updateSurveyEntry(surveyId, entry.id, {
        length_m:     parseFloat(v.localLength)   || null,
        width_m:      parseFloat(v.localWidth)    || null,
        height_m:     parseFloat(v.localHeight)   || null,
        window_count: parseInt(v.localWindows, 10) || null,
        door_count:   parseInt(v.localDoors, 10)   || null,
      });
    } catch { }
  }, [canEdit, entry.id, surveyId, updateSurveyEntry]);
  const lbl = { fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070', display: 'block', marginBottom: 6 };
  const inputSt = { background: '#F4F5F8', boxShadow: 'none' };
  const fmt = v => `${v.toFixed(2).replace('.', ',')} m²`;
  const l = parseFloat(localLength)   || 0;
  const w = parseFloat(localWidth)    || 0;
  const h = parseFloat(localHeight)   || 0;
  const wins = parseInt(localWindows, 10) || 0;
  const drs  = parseInt(localDoors,   10) || 0;
  const floor      = l > 0 && w > 0 ? l * w : 0;
  const wallGross  = floor > 0 && h > 0 ? 2 * (l + w) * h : 0;
  const deductions = wins * 1.5 + drs * 2.0;
  const wallNet    = Math.max(0, wallGross - deductions);
  const SumRow = ({ label, value, muted, bold }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderTop: '1px solid #E8E8EC' }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: muted ? '#8A8F98' : '#5A5F68' }}>{label}</span>
      <b style={{ fontSize: 14, fontWeight: bold ? 800 : 700, color: bold ? '#0E1116' : '#3A3F48', fontFamily: 'var(--font-mono)' }}>{value}</b>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* L / W / H */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {[{ label: t('entryLengthLabel'), val: localLength, set: setLocalLength, step: '0.1' },
          { label: t('entryWidthLabel'),  val: localWidth,  set: setLocalWidth,  step: '0.1' },
          { label: t('entryHeightLabel'), val: localHeight, set: setLocalHeight, step: '0.1' }].map(d => (
          <label key={d.label} style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={lbl}>{d.label}</span>
            <input className="dk-input" type="number" min="0" step={d.step} value={d.val} disabled={!canEdit}
              onChange={e => d.set(e.target.value)} onBlur={handleBlur} style={inputSt} />
          </label>
        ))}
      </div>
      {/* Windows / Doors */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {[{ label: t('entryWindowsLabel'), val: localWindows, set: setLocalWindows },
          { label: t('entryDoorsLabel'),   val: localDoors,   set: setLocalDoors   }].map(d => (
          <label key={d.label} style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={lbl}>{d.label}</span>
            <input className="dk-input" type="number" min="0" step="1" value={d.val} disabled={!canEdit}
              onChange={e => d.set(e.target.value)} onBlur={handleBlur} style={inputSt} />
          </label>
        ))}
      </div>
      {/* Area summary */}
      {floor > 0 && (
        <div style={{ background: '#F4F5F8', borderRadius: 14, padding: '10px 14px' }}>
          <SumRow label={td('desktop.detailMeasFloorLabel')} value={fmt(floor)} />
          <SumRow label={td('desktop.detailMeasCeilLabel')}  value={fmt(floor)} />
          {wallGross > 0 && (
            <>
              {deductions > 0 && <SumRow label={t('areaSummaryDeductions', { windowCount: wins, doorCount: drs })} value={`− ${fmt(deductions)}`} muted />}
              <SumRow label={td('desktop.detailMeasWallLabel')} value={fmt(wallNet)} bold />
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ── EntryForm — add a new section (name + notes only; measurements added later via context menu) ──
export function EntryForm({ surveyId, onSave, onCancel }) {
  const { handleError } = useReadOnlyUpgrade();
  const t  = useTranslations('surveyDetail');
  const tc = useTranslations('common');
  const [name,        setName]        = useState('');
  const [description, setDescription] = useState('');
  const [saving,      setSaving]      = useState(false);
  const [error,       setError]       = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setError(t('entryNameRequired')); return; }
    setSaving(true); setError('');
    try {
      await onSave({ name: name.trim(), description: description.trim() || null });
      onCancel();
    } catch (err) { if (handleError(err)) return; setError(err.message || t('entrySaveError')); setSaving(false); }
  };

  const lbl = { fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070', display: 'block', marginBottom: 6 };
  const inputSt = { background: '#F4F5F8', boxShadow: 'none' };

  return (
    <form onSubmit={handleSubmit}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && (
          <div style={{ background: '#FDECEC', border: '1px solid #FBBABA', color: '#B71C1C', padding: '10px 14px', borderRadius: 14, fontSize: 13, fontWeight: 600, display: 'flex', gap: 8, alignItems: 'center' }}>
            <AlertCircle size={14} style={{ flexShrink: 0 }} /><span>{error}</span>
          </div>
        )}

        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={lbl}>{t('entryNameLabel')}</span>
          <input maxLength={LIMIT.name} className="dk-input" type="text" autoFocus value={name} onChange={e => setName(e.target.value)} placeholder={t('entryNamePlaceholder')} style={inputSt} />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={lbl}>{t('entryNotesLabel')}</span>
          <textarea maxLength={LIMIT.prompt} className="dk-input" rows={4} value={description} onChange={e => setDescription(e.target.value)} placeholder={t('entryNotesPlaceholder')} style={{ ...inputSt, padding: '12px 14px', resize: 'vertical' }} />
        </label>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="dk-btn dk-btn-l" onClick={onCancel} disabled={saving} style={{ flex: 1, justifyContent: 'center' }}>{tc('cancel')}</button>
          <button type="submit" className="dk-btn dk-btn-dark" disabled={saving} style={{ flex: 1, justifyContent: 'center', opacity: saving ? 0.6 : 1 }}>
            {saving ? <><Loader2 size={15} className="animate-spin" aria-hidden="true" />{tc('saving')}</> : t('addRoomBtn')}
          </button>
        </div>
      </div>
    </form>
  );
}
