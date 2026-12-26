'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Mic, Wand2 } from 'lucide-react';
import AudioRecorder from '@/components/AudioRecorder';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

// Step after creating a survey "with AI": describe the job, the AI builds the items (desktop)
export default function AiDescribeStep({ surveyId, onDone, onBusyChange }) {
  const t = useTranslations('mobilePods');
  const [text, setText] = useState('');
  const [labourOnly, setLabourOnly] = useState(false);
  const [micTrigger, setMicTrigger] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const setWorking = (value) => { setBusy(value); onBusyChange?.(value); };

  const generate = async () => {
    setWorking(true); setError('');
    try {
      const note = [{ id: crypto.randomUUID(), text: text.trim(), created_at: new Date().toISOString() }];
      // generate-from-voice reads the note from the database, so it is saved first
      const saved = await apiFetch(`/api/surveys/${surveyId}`, { quiet: true,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_notes: note }),
      });
      const res = saved.ok && await apiFetch(`/api/surveys/${surveyId}/generate-from-voice`, { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ labourOnly }),
      });
      if (!res || !res.ok) {
        const { error: message } = await (res || saved).json().catch(() => ({}));
        setError(message || t('voiceGenError'));
        setWorking(false);
        return;
      }
      onDone();
    } catch {
      setError(t('voiceGenError'));
      setWorking(false);
    }
  };

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.025em', margin: 0 }}>{t('voiceNotesTitle')}</h1>
      <span className="dk-m">{t('aiDescriptionHint')}</span>
      <textarea maxLength={LIMIT.prompt} className="dk-input" autoFocus value={text} disabled={busy} onChange={e => setText(e.target.value)}
        placeholder={t('aiDescriptionPlaceholder')} style={{ height: 180, padding: '12px 14px', resize: 'vertical' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={() => setMicTrigger(n => n + 1)}>
          <Mic size={16} aria-hidden="true" /> {t('roomDictate')}
        </button>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          <input type="checkbox" checked={labourOnly} disabled={busy} onChange={e => setLabourOnly(e.target.checked)} />
          {t('labourOnlyLabel')}
        </label>
      </div>
      <AudioRecorder hideTriggerButton externalTrigger={micTrigger} onError={setError}
        onTranscript={spoken => setText(prev => (prev ? `${prev} ${spoken}` : spoken))} />
      <span className="dk-m">{t('aiDisclaimer')}</span>
      {error && <span className="dk-error" role="alert">{error}</span>}
      <button type="button" className="dk-btn dk-btn-dark" disabled={busy || !text.trim()} onClick={generate} style={{ justifyContent: 'center', height: 52 }}>
        {busy ? <><Loader2 size={18} className="animate-spin" aria-hidden="true" /> {t('roomGeneratingHint')}</> : <><Wand2 size={18} aria-hidden="true" /> {t('generateBtn')}</>}
      </button>
      <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={onDone} style={{ justifyContent: 'center' }}>
        {t('aiSkip')}
      </button>
    </div>
  );
}
