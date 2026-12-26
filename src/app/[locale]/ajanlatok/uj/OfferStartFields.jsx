'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Mic } from 'lucide-react';
import AudioRecorder from '@/components/AudioRecorder';
import { LIMIT } from '@/lib/textLimits';

const LABEL = { fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' };
const COLUMN = { display: 'flex', flexDirection: 'column', gap: 6 };

/** Source offer and which of its sections to take over (desktop). */
export function CopyOfferFields({ quotes, source, selected, onPickQuote, onToggle }) {
  const t = useTranslations('quotes');
  const sections = source.data?.sections || [];
  return (
    <div style={{ ...COLUMN, gap: 10 }}>
      <label style={COLUMN}>
        <span style={LABEL}>{t('originDuplicateDesc')}</span>
        <select className="dk-input" value={source.id} onChange={e => onPickQuote(e.target.value)}>
          <option value="">—</option>
          {quotes.map(q => <option key={q.id} value={q.id}>{q.title}</option>)}
        </select>
      </label>
      {source.id && sections.length > 0 && (
        <div style={{ ...COLUMN, maxHeight: 200, overflowY: 'auto' }}>
          {sections.map(s => (
            <label key={s.id} className="dk-note" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <input type="checkbox" checked={selected.has(s.id)} onChange={() => onToggle(s.id)} />
              <b style={{ fontSize: 13 }}>{s.name}</b>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** Description the AI builds the offer from (desktop). */
export function AiOfferFields({ text, onText, labourOnly, onLabourOnly, onError, busy }) {
  const t = useTranslations('quotes');
  const tm = useTranslations('mobilePods');
  const [micTrigger, setMicTrigger] = useState(0);
  return (
    <div style={{ ...COLUMN, gap: 10 }}>
      <span className="dk-m">{t('aiDescribeGuide')}</span>
      <textarea maxLength={LIMIT.prompt} className="dk-input" value={text} disabled={busy} onChange={e => onText(e.target.value)}
        placeholder={t('aiDescribePlaceholder')} aria-label={t('aiDescribeHeading')} style={{ height: 130, padding: '12px 14px', resize: 'vertical' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={() => setMicTrigger(n => n + 1)}>
          <Mic size={16} aria-hidden="true" /> {t('aiDescribeDictateBtn')}
        </button>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          <input type="checkbox" checked={labourOnly} disabled={busy} onChange={e => onLabourOnly(e.target.checked)} />
          {tm('labourOnlyLabel')}
        </label>
      </div>
      <AudioRecorder hideTriggerButton externalTrigger={micTrigger} onError={onError} hasContent={text.length > 0}
        onTranscript={spoken => onText(prev => (prev ? `${prev}\n${spoken}` : spoken))} />
      {busy && <span className="dk-m" role="status">{t('aiGenerating')}</span>}
    </div>
  );
}
