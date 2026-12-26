'use client';

import { useState } from 'react';
import AudioRecorder from '@/components/AudioRecorder';
import { LIMIT } from '@/lib/textLimits';

/**
 * Content of the "describe the work" sheet: text field with a dictation button and the
 * labour-only switch. `onText` receives a value or an updater, like a state setter.
 */
export default function DescribeWork({ title, hint, placeholder, micLabel, text, onText, onTranscript, recorderHint, color, labourOnly, onToggleLabourOnly, labels }) {
  const [micTrigger, setMicTrigger] = useState(0);
  const append = (spoken) => onText(prev => (prev ? prev + ' ' + spoken : spoken));

  return (
    <>
      <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>{title}</span>
      <span style={{ fontSize: 14, color: '#5A5F68', lineHeight: 1.5 }}>{hint}</span>
      <div style={{ position: 'relative' }}>
        <textarea maxLength={LIMIT.prompt} autoFocus value={text} onChange={e => onText(e.target.value)} placeholder={placeholder}
          style={{ width: '100%', boxSizing: 'border-box', padding: '16px 64px 16px 18px', borderRadius: 18, border: 0, background: '#fff', fontSize: 16, fontWeight: 500, color: '#0E1116', lineHeight: 1.65, resize: 'none', outline: 'none', fontFamily: "'Plus Jakarta Sans', sans-serif", minHeight: 'calc(var(--vvh, 92svh) - 340px)', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 8px 16px -12px rgba(14,17,22,0.4)' }} />
        <button type="button" onClick={() => setMicTrigger(c => c + 1)} aria-label={micLabel}
          style={{ position: 'absolute', right: 10, bottom: 10, width: 44, height: 44, border: 0, borderRadius: 22, background: color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
        </button>
      </div>
      <AudioRecorder hideTriggerButton externalTrigger={micTrigger} onTranscript={onTranscript || append} onError={() => {}} hint={recorderHint} />
      <button type="button" onClick={onToggleLabourOnly}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left' }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{labourOnly ? labels.labourOnly : labels.labourAndMaterial}</span>
        <div style={{ width: 48, height: 28, borderRadius: 14, background: labourOnly ? color : '#D1D5DB', flexShrink: 0, position: 'relative', transition: 'background 0.2s' }}>
          <div style={{ position: 'absolute', top: 4, left: labourOnly ? 24 : 4, width: 20, height: 20, borderRadius: 10, background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' }} />
        </div>
      </button>
    </>
  );
}
