'use client';

import { useState, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import AudioRecorder from '@/components/AudioRecorder';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

export function PropInfoSheet({ survey, surveyId, canEdit, onSave, onClose }) {
  const t  = useTranslations('surveyDetail');
  const tc = useTranslations('common');

  const [plotSize,    setPlotSize]    = useState(() => survey.plot_size_m2       != null ? String(survey.plot_size_m2)       : '');
  const [gardenSize,  setGardenSize]  = useState(() => survey.garden_size_m2     != null ? String(survey.garden_size_m2)     : '');
  const [phases,      setPhases]      = useState(() => survey.electrical_phases  != null ? String(survey.electrical_phases)  : '');
  const [ampere,      setAmpere]      = useState(() => survey.electrical_ampere  != null ? String(survey.electrical_ampere)  : '');
  const [voltage,     setVoltage]     = useState(() => survey.electrical_voltage != null ? String(survey.electrical_voltage) : '');
  const [heatingType, setHeatingType] = useState(() => survey.heating_type       || '');
  const [propNotes,   setPropNotes]   = useState(() => survey.property_notes     || '');
  const [aiStatus,    setAiStatus]    = useState('idle');
  const [saving,      setSaving]      = useState(false);

  const valuesRef = useRef({});
  valuesRef.current = { plotSize, gardenSize, phases, ampere, voltage, heatingType, propNotes };

  const saveAll = useCallback(async (overrides = {}) => {
    const v = { ...valuesRef.current, ...overrides };
    setSaving(true);
    try {
      await onSave({
        plot_size_m2:       v.plotSize    ? Number(v.plotSize)    : null,
        garden_size_m2:     v.gardenSize  ? Number(v.gardenSize)  : null,
        electrical_phases:  v.phases      ? Number(v.phases)      : null,
        electrical_ampere:  v.ampere      ? Number(v.ampere)      : null,
        electrical_voltage: v.voltage     ? Number(v.voltage)     : null,
        heating_type:       v.heatingType.trim() || null,
        property_notes:     v.propNotes.trim()   || null,
      });
    } catch {}
    setSaving(false);
  }, [onSave]);

  const handleTranscript = useCallback(async (text) => {
    setAiStatus('filling');
    const overrides = {};
    try {
      const res = await apiFetch(`/api/surveys/${surveyId}/fill-property`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('propertyAiBannerError'));
      const f = data.fields;
      if (f.plot_size_m2    != null) { setPlotSize(String(f.plot_size_m2));     overrides.plotSize    = String(f.plot_size_m2); }
      if (f.garden_size_m2  != null) { setGardenSize(String(f.garden_size_m2)); overrides.gardenSize  = String(f.garden_size_m2); }
      if (f.electrical_phases != null) { setPhases(String(f.electrical_phases)); overrides.phases     = String(f.electrical_phases); }
      if (f.electrical_ampere != null) { setAmpere(String(f.electrical_ampere)); overrides.ampere     = String(f.electrical_ampere); }
      if (f.electrical_voltage != null) { setVoltage(String(f.electrical_voltage)); overrides.voltage = String(f.electrical_voltage); }
      if (f.heating_type)   { setHeatingType(f.heating_type);  overrides.heatingType = f.heating_type; }
      if (f.property_notes) {
        const merged = propNotes.trim() ? propNotes.trim() + '\n\n' + f.property_notes : f.property_notes;
        setPropNotes(merged); overrides.propNotes = merged;
      }
      setAiStatus('saving');
      await saveAll(overrides);
      setAiStatus('done');
      setTimeout(() => setAiStatus('idle'), 2500);
    } catch {
      setAiStatus('error');
      setTimeout(() => setAiStatus('idle'), 3000);
    }
  }, [surveyId, propNotes, t, saveAll]);

  const FLD = { height: 54, border: 0, borderRadius: 18, background: '#fff', padding: '0 14px', fontSize: 16, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 8px 16px -12px rgba(14,17,22,0.4)', width: '100%', boxSizing: 'border-box' };
  const LBL = { fontSize: 13, fontWeight: 700, color: '#0E1116', marginBottom: 4, display: 'block' };

  return (
    <Sheet
      onClose={onClose}
      ariaLabel={t('propertyTitle')}
      maxHeight="94svh"
      gap={14}
      footer={canEdit ? (
        <button
          type="button"
          onClick={() => saveAll().then(() => onClose())}
          disabled={saving || aiStatus === 'filling' || aiStatus === 'saving'}
          style={{ height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', opacity: saving || aiStatus === 'filling' || aiStatus === 'saving' ? 0.6 : 1, width: '100%' }}
        >
          {saving ? tc('saving') : tc('save')}
        </button>
      ) : undefined}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, color: '#0E1116' }}>{t('propertyTitle')}</span>
        <button type="button" onClick={onClose} style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }} aria-label={tc('close')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>

      {/* AI status banner */}
      {aiStatus !== 'idle' && (
        <div style={{ padding: '10px 14px', borderRadius: 16, background: aiStatus === 'error' ? '#FDECEC' : aiStatus === 'done' ? '#E6F4ED' : '#F7F5EF', color: aiStatus === 'error' ? '#B71C1C' : aiStatus === 'done' ? '#14532D' : '#5A5F68', fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
          {(aiStatus === 'filling' || aiStatus === 'saving') && (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }}>
              <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0" opacity=".25"/><path d="M21 12a9 9 0 00-9-9"/>
            </svg>
          )}
          {aiStatus === 'done' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
          {aiStatus === 'filling' && t('propertyAiBannerProcessing')}
          {aiStatus === 'saving'  && t('propertyAiBannerSaving')}
          {aiStatus === 'done'    && t('propertyAiBannerDone')}
          {aiStatus === 'error'   && t('propertyAiBannerError')}
        </div>
      )}

      {/* Dictation row — only for editors (owner/admin) */}
      {canEdit && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 20, background: '#F7F5EF' }}>
          <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: '#5A5F68', lineHeight: 1.4 }}>{t('propertyHint')}</span>
          <AudioRecorder
            disabled={aiStatus !== 'idle'}
            hasContent={!!propNotes.trim()}
            onTranscript={handleTranscript}
            onError={() => setAiStatus('idle')}
            hint={t('propertyHint')}
          />
        </div>
      )}

      {canEdit && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label>
              <span style={LBL}>{t('propertyPlotLabel')}</span>
              <input type="number" min="0" inputMode="decimal" style={FLD} value={plotSize} onChange={e => setPlotSize(e.target.value)} placeholder="800" />
            </label>
            <label>
              <span style={LBL}>{t('propertyGardenLabel')}</span>
              <input type="number" min="0" inputMode="decimal" style={FLD} value={gardenSize} onChange={e => setGardenSize(e.target.value)} placeholder="200" />
            </label>
            <label>
              <span style={LBL}>{t('propertyPhasesLabel')}</span>
              <select style={{ ...FLD, appearance: 'none' }} value={phases} onChange={e => setPhases(e.target.value)}>
                <option value="">–</option>
                <option value="1">{t('propertyPhase1')}</option>
                <option value="3">{t('propertyPhase3')}</option>
              </select>
            </label>
            <label>
              <span style={LBL}>{t('propertyAmpereLabel')}</span>
              <input type="number" min="0" inputMode="decimal" style={FLD} value={ampere} onChange={e => setAmpere(e.target.value)} placeholder="63" />
            </label>
            <label>
              <span style={LBL}>{t('propertyVoltageLabel')}</span>
              <input type="number" min="0" inputMode="decimal" style={FLD} value={voltage} onChange={e => setVoltage(e.target.value)} placeholder="230" />
            </label>
            <label>
              <span style={LBL}>{t('propertyHeatingTypeLabel')}</span>
              <input maxLength={LIMIT.name} type="text" style={FLD} value={heatingType} onChange={e => setHeatingType(e.target.value)} />
            </label>
          </div>
          <label>
            <span style={LBL}>{t('propertyNotesLabel')}</span>
            <textarea maxLength={LIMIT.text} style={{ ...FLD, height: 86, padding: '12px 14px', resize: 'none' }} value={propNotes} onChange={e => setPropNotes(e.target.value)} placeholder={t('propertyNotesPlaceholder')} />
          </label>
        </>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </Sheet>
  );
}
