'use client';

import { useState } from 'react';
import { Loader2, AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { contrastFor } from './proShared';

const MAX = 500; // the server cuts at the same length

// After the enquiry is sent: describe the job, then answer the questionnaire written for it.
export default function PreCheckStep({ slug, leadId, firstText, accent, accentRgb, i18n }) {
  const [text, setText] = useState(firstText.slice(0, MAX));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const start = async (e) => {
    e.preventDefault();
    if (text.trim().length < 10) { setErr(i18n.precheckTooShort); return; }
    setBusy(true); setErr('');
    try {
      const r = await fetch(`/api/pro/${slug}/precheck`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId, description: text }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.token) { window.location.assign(`/precheck/${d.token}`); return; }
      setErr(d.error || i18n.errGeneric);
    } catch { setErr(i18n.errNetwork); }
    setBusy(false);
  };

  return (
    <form onSubmit={start} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', color: '#ffffff' }}>
      <p style={{ margin: 0, display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.875rem', color: 'rgba(255,255,255,0.7)' }}>
        <CheckCircle2 size={18} style={{ color: '#22c55e' }} /> {i18n.formSuccessHeading}
      </p>
      <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>{i18n.precheckHeading}</h3>
      <p style={{ margin: 0, fontSize: '0.875rem', lineHeight: 1.6, color: 'rgba(255,255,255,0.7)' }}>{i18n.precheckBody}</p>
      <label htmlFor="precheck-text" style={{ fontSize: '0.775rem', fontWeight: 600, color: 'rgba(255,255,255,0.7)' }}>{i18n.precheckLabel}</label>
      <textarea id="precheck-text" className="sp-input" rows={5} maxLength={MAX} value={text} disabled={busy}
        onChange={e => setText(e.target.value)} placeholder={i18n.precheckPlaceholder} style={{ resize: 'vertical' }} />
      <span style={{ alignSelf: 'flex-end', fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)' }}>{text.length} / {MAX}</span>
      {err && (
        <p role="alert" style={{ margin: 0, fontSize: '0.8rem', color: '#fca5a5', display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
          <AlertCircle size={13} /> {err}
        </p>
      )}
      <button type="submit" disabled={busy} style={{
        minHeight: 48, borderRadius: 12, background: accent, color: contrastFor(accentRgb), border: 'none',
        fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', opacity: busy ? 0.7 : 1,
      }}>
        {busy ? <><Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> {i18n.precheckWorking}</> : <>{i18n.precheckStart} <ArrowRight size={15} /></>}
      </button>
      <p style={{ margin: 0, fontSize: '0.75rem', lineHeight: 1.5, color: 'rgba(255,255,255,0.5)' }}>{i18n.precheckPrivacy}</p>
    </form>
  );
}
