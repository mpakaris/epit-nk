'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Loader2, Mic, Sparkles, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import Modal from '@/components/Modal';
import AudioRecorder from '@/components/AudioRecorder';
import { huf } from '@/components/desktop/ProductPicker';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

const PROPERTY_FIELDS = [
  { key: 'plot_size_m2',       label: 'propertyPlotLabel',    number: true },
  { key: 'garden_size_m2',     label: 'propertyGardenLabel',  number: true },
  { key: 'electrical_phases',  label: 'propertyPhasesLabel',  number: true },
  { key: 'electrical_ampere',  label: 'propertyAmpereLabel',  number: true },
  { key: 'electrical_voltage', label: 'propertyVoltageLabel', number: true },
  { key: 'heating_type',       label: 'propertyHeatingTypeLabel' },
  { key: 'property_notes',     label: 'propertyNotesLabel', long: true },
];

const asText = (v) => (v == null ? '' : String(v));

/** Plot, electrics and heating of the property, typed or dictated. Mount only while open. */
export function PropertyModal({ survey, canEdit, canUseAI, onUpgrade, onSave, onClose }) {
  const t = useTranslations('surveyDetail');
  const tc = useTranslations('common');
  const [values, setValues] = useState(() => Object.fromEntries(PROPERTY_FIELDS.map(f => [f.key, asText(survey[f.key])])));
  const [busy, setBusy] = useState(false);
  const [filled, setFilled] = useState(false);
  const [error, setError] = useState('');

  const set = (key, value) => setValues(prev => ({ ...prev, [key]: value }));

  // Errors are thrown so the recorder shows them
  const dictated = async (transcript) => {
    const res = await apiFetch(`/api/surveys/${survey.id}/fill-property`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || t('propertyAiBannerError'));
    setValues(prev => {
      const next = { ...prev };
      for (const { key } of PROPERTY_FIELDS) {
        const value = data.fields?.[key];
        if (value == null || value === '') continue;
        next[key] = key === 'property_notes' && prev[key].trim() ? `${prev[key].trim()}\n\n${value}` : String(value);
      }
      return next;
    });
    setFilled(true);
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    const payload = Object.fromEntries(PROPERTY_FIELDS.map(f => {
      const value = values[f.key].trim();
      return [f.key, value ? (f.number ? Number(value) : value) : null];
    }));
    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      setError(err.message || t('statusSaveError'));
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={t('propertyTitle')} maxWidth="560px">
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {canEdit && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="dk-m" style={{ flex: 1 }}>{t('propertyHint')}</span>
            {canUseAI
              ? <AudioRecorder onTranscript={dictated} onError={setError} hint={t('propertyHint')} />
              : <button type="button" className="dk-btn dk-btn-l" onClick={onUpgrade}><Mic size={15} aria-hidden="true" /></button>}
          </div>
        )}
        {filled && <span className="dk-ok" role="status">{t('propertyAiFilled')}</span>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {PROPERTY_FIELDS.map(f => (
            <label key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: 4, gridColumn: f.long ? '1 / -1' : undefined }}>
              <span className="dk-m">{t(f.label)}</span>
              {f.key === 'electrical_phases' ? (
                <select className="dk-input" disabled={!canEdit} value={values[f.key]} onChange={e => set(f.key, e.target.value)}>
                  <option value="">–</option>
                  <option value="1">{t('propertyPhase1')}</option>
                  <option value="3">{t('propertyPhase3')}</option>
                </select>
              ) : f.long ? (
                <textarea maxLength={LIMIT.text} className="dk-input" disabled={!canEdit} value={values[f.key]} onChange={e => set(f.key, e.target.value)}
                  placeholder={t('propertyNotesPlaceholder')} style={{ height: 90, padding: '12px 14px', resize: 'vertical' }} />
              ) : (
                <input maxLength={f.number ? 10 : LIMIT.name} className="dk-input" disabled={!canEdit} type={f.number ? 'number' : 'text'} min="0"
                  value={values[f.key]} onChange={e => set(f.key, e.target.value)} />
              )}
            </label>
          ))}
        </div>
        {error && <span className="dk-error" role="alert">{error}</span>}
        {canEdit && (
          <button type="submit" className="dk-btn dk-btn-dark" disabled={busy} style={{ justifyContent: 'center' }}>
            {busy ? tc('saving') : tc('save')}
          </button>
        )}
      </form>
    </Modal>
  );
}

/**
 * Ask the AI for items in one room, by text or voice. Mount only while open.
 * Dictated or typed text also fills the room's measurements.
 */
export function AiItemsModal({ surveyId, entry, hasItems, onClose }) {
  const t = useTranslations('mobilePods');
  const { updateSurveyEntry, generateSurveyEntryItems, fetchSurveyMedia } = useApp();
  const [text, setText] = useState('');
  const [labourOnly, setLabourOnly] = useState(false);
  const [micTrigger, setMicTrigger] = useState(0);
  const [step, setStep] = useState('idle'); // idle | working
  const [error, setError] = useState('');

  const generate = async (e) => {
    e.preventDefault();
    const request = text.trim();
    if (!request) return;
    setStep('working'); setError('');

    const note = { id: crypto.randomUUID(), text: request, created_at: new Date().toISOString() };
    updateSurveyEntry(surveyId, entry.id, { voice_notes: [...(entry.voice_notes || []), note] }).catch(() => {});

    let description = request;
    const measures = {};
    try {
      const res = await apiFetch(`/api/surveys/${surveyId}/entries/${entry.id}/fill-entry`, { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: request }),
      });
      if (res.ok) {
        const fields = (await res.json()).fields || {};
        for (const key of ['width_m', 'length_m', 'height_m', 'size_m2', 'window_count', 'door_count']) {
          if (fields[key] != null) measures[key] = fields[key];
        }
        if (fields.description) description = fields.description;
      }
    } catch {
      // measurements are optional; the items are generated from the request anyway
    }

    try {
      if (Object.keys(measures).length > 0) await updateSurveyEntry(surveyId, entry.id, measures);
      await generateSurveyEntryItems(surveyId, entry.id, { deltaPrompt: description, labourOnly });
      await fetchSurveyMedia(surveyId).catch(() => {});
      onClose();
    } catch (err) {
      setError(err.message || t('itemsAiError'));
      setStep('idle');
    }
  };

  const working = step === 'working';

  return (
    <Modal isOpen onClose={working ? () => {} : onClose} hideClose={working}
      title={`${hasItems ? t('roomAddMore') : t('roomDescribeWork')} · ${entry.name}`} maxWidth="560px">
      {working ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '24px 0' }} role="status">
          <Loader2 size={22} className="animate-spin" aria-hidden="true" />
          <span className="dk-m">{t('roomGeneratingHint')}</span>
        </div>
      ) : (
        <form onSubmit={generate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="dk-m">{hasItems ? t('roomAddMoreHint') : t('roomDescribeWorkHint')}</span>
          <textarea maxLength={LIMIT.prompt} className="dk-input" autoFocus value={text} onChange={e => setText(e.target.value)}
            placeholder={hasItems ? t('roomAddMorePlaceholder') : t('roomDescribeWorkPlaceholder')}
            style={{ height: 140, padding: '12px 14px', resize: 'vertical' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button type="button" className="dk-btn dk-btn-l" onClick={() => setMicTrigger(n => n + 1)}>
              <Mic size={16} aria-hidden="true" /> {t('roomDictate')}
            </button>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
              <input type="checkbox" checked={labourOnly} onChange={e => setLabourOnly(e.target.checked)} />
              {t('labourOnlyLabel')}
            </label>
          </div>
          <AudioRecorder hideTriggerButton externalTrigger={micTrigger} onError={setError}
            onTranscript={spoken => setText(prev => (prev ? `${prev} ${spoken}` : spoken))} />
          {error && <span className="dk-error" role="alert">{error}</span>}
          <button type="submit" className="dk-btn dk-btn-dark" disabled={!text.trim()} style={{ justifyContent: 'center' }}>
            <Sparkles size={16} aria-hidden="true" /> {t('roomGenerateBtn')}
          </button>
        </form>
      )}
    </Modal>
  );
}

/** AI suggestions of a room: not part of the survey until accepted. */
export function Suggestions({ items, canAct, onAccept, onReject, typeLabel }) {
  const t = useTranslations('mobilePods');
  const [busy, setBusy] = useState(false);
  if (items.length === 0) return null;

  const run = async (action, list) => {
    setBusy(true);
    await action(list);
    setBusy(false);
  };

  return (
    <div className="dk-suggest">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Sparkles size={16} aria-hidden="true" />
        <b style={{ flex: 1 }}>{t('itemsSuggestionBadge')} ({items.length})</b>
        {canAct && (
          <>
            <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={() => run(onReject, items)}>{t('itemsRejectAllBtn')}</button>
            <button type="button" className="dk-btn dk-btn-dark" disabled={busy} onClick={() => run(onAccept, items)}>{t('itemsAcceptAllBtn')}</button>
          </>
        )}
      </div>
      {items.map(item => (
        <div key={item.id} className="dk-suggest-row">
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <b>{item.description}</b>
            <span className="dk-m">
              {[typeLabel(item), item.quantity != null && `${item.quantity} ${item.unit || ''}`.trim(), item.pricing_product_name,
                item.suggested_price_huf != null && t('itemPriceHuf', { amount: huf(item.suggested_price_huf) })].filter(Boolean).join(' · ')}
            </span>
          </span>
          {canAct && (
            <>
              <button type="button" className="dk-btn dk-btn-l" style={{ width: 44, padding: 0, justifyContent: 'center' }} disabled={busy}
                onClick={() => run(onReject, [item])} aria-label={`${t('itemsRejectBtn')}: ${item.description}`}>
                <X size={16} aria-hidden="true" />
              </button>
              <button type="button" className="dk-btn dk-btn-dark" style={{ width: 44, padding: 0, justifyContent: 'center' }} disabled={busy}
                onClick={() => run(onAccept, [item])} aria-label={`${t('itemsAcceptBtn')}: ${item.description}`}>
                <Check size={16} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

export function costTotals(items) {
  const sum = (list) => Math.max(0, list.reduce((s, i) => s + Number(i.suggested_price_huf || 0), 0));
  const labour = sum(items.filter(i => i.entry_type !== 'material'));
  const material = sum(items.filter(i => i.entry_type === 'material'));
  return { labour, material, total: labour + material };
}

/** Property data, cost estimate and dictated notes above the rooms. */
export function SurveySummary({ survey, entries, items, onEditProperty }) {
  const t = useTranslations('mobilePods');
  const ts = useTranslations('surveyDetail');
  const locale = useLocale();
  const [open, setOpen] = useState(null); // one transcript

  const { labour, material, total } = costTotals(items);
  const chips = [
    survey.plot_size_m2 != null && ts('propertyPillPlot', { value: survey.plot_size_m2 }),
    survey.garden_size_m2 != null && ts('propertyPillGarden', { value: survey.garden_size_m2 }),
    survey.electrical_phases != null && `${survey.electrical_phases}F${survey.electrical_ampere ? ` ${survey.electrical_ampere}A` : ''}`,
    survey.heating_type,
  ].filter(Boolean);

  const notes = [
    ...(survey.voice_notes || []).map((n, i) => ({ ...n, n: i + 1, group: t('transcriptGroupGeneral') })),
    ...entries.flatMap(e => (e.voice_notes || []).map((n, i) => ({ ...n, n: i + 1, group: e.name }))),
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
      <button type="button" className="dk-card dk-summary" onClick={onEditProperty}>
        <b>{ts('propertyTitle')}</b>
        <span className="dk-m">{chips.length ? chips.join(' · ') : ts('propertyNoData')}</span>
        {survey.property_notes && <span className="dk-m dk-clamp">{survey.property_notes}</span>}
      </button>

      <div className="dk-card dk-summary">
        <b>{t('costPodTitle')}</b>
        <span className="dk-summary-row"><span>{t('costLabourLabel')}</span><b>{t('itemPriceHuf', { amount: huf(labour) })}</b></span>
        <span className="dk-summary-row"><span>{t('costMaterialLabel')}</span><b>{t('itemPriceHuf', { amount: huf(material) })}</b></span>
        <span className="dk-summary-row"><span>{t('roomTotalCostLabel')}</span><b>{t('itemPriceHuf', { amount: huf(total) })}</b></span>
      </div>

      {notes.length > 0 && (
        <div className="dk-card dk-summary" style={{ maxHeight: 180, overflowY: 'auto' }}>
          <b>{t('transcriptsTitle')}</b>
          {notes.map(note => (
            <button key={note.id || `${note.group}-${note.n}`} type="button" className="dk-note" onClick={() => setOpen(note)}>
              <span className="dk-m">{note.group} · {t('recordingLabel', { n: note.n })}{note.created_at ? ` · ${new Date(note.created_at).toLocaleDateString(locale)}` : ''}</span>
              <span className="dk-note-body dk-clamp">{note.text}</span>
            </button>
          ))}
        </div>
      )}

      <Modal isOpen={!!open} onClose={() => setOpen(null)} title={open ? `${open.group} · ${t('recordingLabel', { n: open.n })}` : ''} maxWidth="520px">
        <p style={{ margin: 0, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{open?.text}</p>
      </Modal>
    </div>
  );
}
