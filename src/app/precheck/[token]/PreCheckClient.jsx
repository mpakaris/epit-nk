'use client';

import { useState, useRef, useCallback } from 'react';
import { LIMIT } from '@/lib/textLimits';

const ACCENT = '#0284C7';
const DEEP   = '#0C2340';
const GLASS  = 'rgba(255,255,255,0.12)';

const ANSWER_TYPE_LABELS = {
  yesno: ['Igen', 'Nem', 'Nem tudom'],
};

export default function PreCheckClient({ preCheck, token, preview = false }) {
  const { title, questions = [] } = preCheck;

  const [step, setStep]           = useState(0);
  const [answers, setAnswers]     = useState({});
  const [clientNote, setClientNote] = useState('');
  const [media, setMedia]         = useState([]); // { id, url, mime, name }
  const [uploading, setUploading] = useState(false);
  const [uploadQueue, setUploadQueue] = useState([]); // filenames being uploaded
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted]   = useState(false);
  const [error, setError]         = useState('');
  const [lightbox, setLightbox]   = useState(null); // index into media[]
  const fileRef = useRef(null);

  const currentQ    = step >= 1 && step <= questions.length ? questions[step - 1] : null;
  const isMediaStep = step === questions.length + 1;

  const setAnswer = useCallback((qId, value, multi = false) => {
    if (!multi) {
      setAnswers(prev => ({ ...prev, [qId]: value }));
    } else {
      setAnswers(prev => {
        const cur = Array.isArray(prev[qId]) ? prev[qId] : [];
        const next = cur.includes(value) ? cur.filter(v => v !== value) : [...cur, value];
        return { ...prev, [qId]: next };
      });
    }
  }, []);

  const handleNext = useCallback(() => {
    setError('');
    setStep(s => s + 1);
  }, []);

  const handleUpload = useCallback(async (files) => {
    if (!files?.length) return;
    const names = Array.from(files).map(f => f.name);
    setUploadQueue(names);
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      Array.from(files).forEach(f => fd.append('files', f));
      const res = await fetch(`/api/check/${token}/upload`, { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Feltöltési hiba.'); return; }
      setMedia(prev => [...prev, ...data.media.map(m => ({ id: m.id, url: m.public_url, mime: m.mime_type, name: m.file_name }))]);
    } finally {
      setUploading(false);
      setUploadQueue([]);
      if (fileRef.current) fileRef.current.value = '';
    }
  }, [token]);

  const handleDeleteMedia = useCallback(async (mediaId) => {
    setMedia(prev => prev.filter(m => m.id !== mediaId));
    if (lightbox !== null) {
      setLightbox(prev => {
        const newLen = media.length - 1;
        if (newLen === 0) return null;
        return Math.min(prev, newLen - 1);
      });
    }
    await fetch(`/api/check/${token}/upload`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mediaId }),
    }).catch(() => {});
  }, [token, lightbox, media.length]);

  const handleSubmit = useCallback(async () => {
    setSubmitting(true);
    setError('');
    try {
      const answersArr = questions.map(q => ({
        question_id:   q.id,
        question_text: q.text,
        answer_type:   q.answer_type,
        value:         answers[q.id] ?? null,
      }));
      const res = await fetch(`/api/check/${token}/submit`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ answers: answersArr, client_note: clientNote }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Hiba történt. Kérjük, próbáld újra.'); return; }
      setSubmitted(true);
      setStep(questions.length + 2);
    } finally {
      setSubmitting(false);
    }
  }, [questions, answers, clientNote, token]);

  const progress = step === 0 ? 0 : Math.round((step / (questions.length + 1)) * 100);

  // ── Lightbox ──────────────────────────────────────────────────────────────
  if (lightbox !== null && media[lightbox]) {
    const m = media[lightbox];
    return (
      <div style={{ position: 'fixed', inset: 0, background: '#000', zIndex: 999, display: 'flex', flexDirection: 'column' }}>
        {/* Top bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', paddingTop: 'calc(env(safe-area-inset-top) + 16px)' }}>
          <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14, fontWeight: 700 }}>{lightbox + 1} / {media.length}</span>
          <button onClick={() => setLightbox(null)}
            style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(255,255,255,0.12)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
        </div>

        {/* Media */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' }}>
          {/* Prev */}
          {lightbox > 0 && (
            <button onClick={() => setLightbox(i => i - 1)}
              style={{ position: 'absolute', left: 12, zIndex: 2, width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(255,255,255,0.15)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
          )}
          {m.mime.startsWith('image/')
            ? <img src={m.url} alt={m.name} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
            : <video src={m.url} controls style={{ maxWidth: '100%', maxHeight: '100%' }} />
          }
          {/* Next */}
          {lightbox < media.length - 1 && (
            <button onClick={() => setLightbox(i => i + 1)}
              style={{ position: 'absolute', right: 12, zIndex: 2, width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(255,255,255,0.15)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
            </button>
          )}
        </div>

        {/* Delete */}
        <div style={{ padding: '20px', paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)', display: 'flex', justifyContent: 'center' }}>
          <button onClick={() => handleDeleteMedia(m.id)}
            style={{ height: 52, padding: '0 28px', border: 0, borderRadius: 26, background: 'rgba(239,68,68,0.2)', color: '#FCA5A5', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>
            Törlés
          </button>
        </div>
      </div>
    );
  }

  // ── Done screen ───────────────────────────────────────────────────────────
  if (submitted || step === questions.length + 2) {
    return (
      <div style={{ minHeight: '100svh', background: DEEP, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 24px', textAlign: 'center', color: '#fff', fontFamily: "'Plus Jakarta Sans',system-ui,sans-serif" }}>
        <div style={{ width: 88, height: 88, borderRadius: 44, background: 'rgba(2,132,199,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>
        </div>
        <h1 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 28, fontWeight: 700, margin: '0 0 12px', lineHeight: 1.1 }}>Köszönjük!</h1>
        <p style={{ fontSize: 16, color: 'rgba(255,255,255,0.65)', lineHeight: 1.6, maxWidth: 320, margin: '0 auto' }}>
          A válaszaid megérkeztek a szakemberhez. Hamarosan felveszi veled a kapcsolatot.
        </p>
        <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.3)', marginTop: 48 }}>OkosSzaki · okosszaki.hu</p>
      </div>
    );
  }

  // ── Media grid (shared between media step and photo question) ─────────────
  const MediaGrid = () => (
    <>
      {/* Upload spinner rows */}
      {uploading && uploadQueue.map((name, i) => (
        <div key={i} style={{ aspectRatio: '1', minWidth: 0, borderRadius: 14, background: 'rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }}><path d="M21 12a9 9 0 11-6.219-8.56"/></svg>
          <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', textAlign: 'center', padding: '0 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>{name}</span>
        </div>
      ))}
      {/* Uploaded thumbnails */}
      {media.map((m, i) => (
        <div key={m.id} style={{ aspectRatio: '1', minWidth: 0, borderRadius: 14, overflow: 'hidden', position: 'relative', background: 'rgba(255,255,255,0.08)' }}>
          <button type="button" onClick={() => setLightbox(i)}
            style={{ width: '100%', height: '100%', border: 0, padding: 0, cursor: 'pointer', display: 'block', background: 'transparent' }}>
            {m.mime.startsWith('image/')
              ? <img src={m.url} alt={m.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              : <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
                  <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)' }}>Videó</span>
                </div>
            }
          </button>
          <button type="button" onClick={() => handleDeleteMedia(m.id)} aria-label="Törlés"
            style={{ position: 'absolute', top: 5, right: 5, width: 26, height: 26, border: 0, borderRadius: 13, background: 'rgba(0,0,0,0.65)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', backdropFilter: 'blur(4px)' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
      ))}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </>
  );

  return (
    <div style={{ height: '100svh', background: '#EDEBE5', fontFamily: "'Plus Jakarta Sans',system-ui,sans-serif", color: '#fff', display: 'flex', flexDirection: 'column' }}>
    <div style={{ maxWidth: 1000, width: '100%', margin: '0 auto', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: DEEP }}>

      {/* Preview banner */}
      {preview && (
        <div style={{ background: '#F59E0B', color: '#0E1116', padding: '10px 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 13, fontWeight: 700, letterSpacing: '.03em' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          Előnézet — az ügyfél nem látja ezt a sávot
        </div>
      )}

      {/* Header */}
      <header style={{ padding: 'calc(env(safe-area-inset-top) + 20px) 32px 24px', background: ACCENT, borderRadius: '0 0 32px 32px', position: 'relative', overflow: 'hidden' }}>
        <span aria-hidden="true" style={{ position: 'absolute', right: -80, top: -100, width: 320, height: 320, borderRadius: 160, background: 'rgba(255,255,255,0.08)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative', maxWidth: 680, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 22, fontWeight: 700, color: '#fff', letterSpacing: '-0.01em' }}>
              okosszaki<span style={{ color: 'rgba(255,255,255,0.5)' }}>.</span>
            </span>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Előzetes kérdőív</span>
          </div>
          <h1 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 28, fontWeight: 700, margin: 0, lineHeight: 1.2 }}>{title}</h1>
        </div>
        {step > 0 && (
          <div style={{ marginTop: 16, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progress}%`, background: '#fff', borderRadius: 2, transition: 'width 0.3s ease' }} />
          </div>
        )}
        {step > 0 && <span style={{ display: 'block', marginTop: 6, fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.65)' }}>{step} / {questions.length + 1}</span>}
      </header>

      {/* Body */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '32px 20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ maxWidth: 680, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Intro */}
        {step === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingTop: 16 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 24, fontWeight: 700, lineHeight: 1.1 }}>Pár rövid kérdés a munkáról</span>
            <span style={{ fontSize: 15, color: 'rgba(255,255,255,0.65)', lineHeight: 1.6 }}>A szakember előzetesen szeretne tájékozódni, hogy felkészülhessen a kiszállásra. A kitöltés kb. 2–3 percet vesz igénybe.</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[`${questions.length} kérdés`, 'Fotófeltöltés lehetséges', 'Kb. 2–3 perc'].map((item, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 18, background: GLASS }}>
                  <div style={{ flexShrink: 0, width: 32, height: 32, borderRadius: 16, background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>
                  </div>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>{item}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Question */}
        {currentQ && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingTop: 8 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 22, fontWeight: 700, lineHeight: 1.3 }}>{currentQ.text}</span>

            {currentQ.answer_type === 'text' && (
              <textarea maxLength={LIMIT.text} value={answers[currentQ.id] || ''} onChange={e => setAnswer(currentQ.id, e.target.value)}
                placeholder="Írd ide a válaszod…" rows={4}
                style={{ width: '100%', boxSizing: 'border-box', padding: '14px 16px', borderRadius: 20, border: 0, background: '#fff', fontSize: 16, fontWeight: 500, color: '#0E1116', lineHeight: 1.6, resize: 'none', outline: 'none', fontFamily: 'inherit' }} />
            )}

            {currentQ.answer_type === 'number' && (
              <input type="number" inputMode="decimal" value={answers[currentQ.id] || ''} onChange={e => setAnswer(currentQ.id, e.target.value)}
                placeholder="0"
                style={{ width: '100%', boxSizing: 'border-box', height: 60, padding: '0 20px', borderRadius: 20, border: 0, background: '#fff', fontSize: 22, fontWeight: 700, color: '#0E1116', outline: 'none', fontFamily: 'inherit' }} />
            )}

            {currentQ.answer_type === 'yesno' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {ANSWER_TYPE_LABELS.yesno.map(opt => (
                  <button key={opt} type="button" onClick={() => setAnswer(currentQ.id, opt)}
                    style={{ width: '100%', height: 60, border: 0, borderRadius: 20, background: answers[currentQ.id] === opt ? ACCENT : '#fff', color: answers[currentQ.id] === opt ? '#fff' : '#0E1116', fontSize: 17, fontWeight: 700, cursor: 'pointer', textAlign: 'left', padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: answers[currentQ.id] === opt ? `0 0 0 3px ${ACCENT}` : 'none' }}>
                    {opt}
                    {answers[currentQ.id] === opt && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
                  </button>
                ))}
              </div>
            )}

            {currentQ.answer_type === 'choice' && Array.isArray(currentQ.choices) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {currentQ.choices.map(opt => (
                  <button key={opt} type="button" onClick={() => setAnswer(currentQ.id, opt)}
                    style={{ width: '100%', minHeight: 56, padding: '12px 20px', border: 0, borderRadius: 20, background: answers[currentQ.id] === opt ? ACCENT : '#fff', color: answers[currentQ.id] === opt ? '#fff' : '#0E1116', fontSize: 16, fontWeight: 700, cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: answers[currentQ.id] === opt ? `0 0 0 3px ${ACCENT}` : 'none' }}>
                    {opt}
                    {answers[currentQ.id] === opt && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
                  </button>
                ))}
              </div>
            )}

            {currentQ.answer_type === 'multiselect' && Array.isArray(currentQ.choices) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.5)', marginBottom: 2 }}>Több opciót is jelölhetsz</span>
                {currentQ.choices.map(opt => {
                  const sel = Array.isArray(answers[currentQ.id]) && answers[currentQ.id].includes(opt);
                  return (
                    <button key={opt} type="button" onClick={() => setAnswer(currentQ.id, opt, true)}
                      style={{ width: '100%', minHeight: 56, padding: '12px 16px', border: `2px solid ${sel ? ACCENT : 'rgba(255,255,255,0.15)'}`, borderRadius: 20, background: sel ? ACCENT : 'rgba(255,255,255,0.07)', color: '#fff', fontSize: 15, fontWeight: 600, cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 14 }}>
                      <span style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 6, border: `2px solid ${sel ? '#fff' : 'rgba(255,255,255,0.4)'}`, background: sel ? '#fff' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {sel && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="3.2" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
                      </span>
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Media + note step */}
        {isMediaStep && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingTop: 8 }}>
            <div>
              <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 22, fontWeight: 700 }}>Fotók & megjegyzés</span>
              <p style={{ margin: '8px 0 0', fontSize: 15, color: 'rgba(255,255,255,0.65)', lineHeight: 1.5 }}>Tölts fel képeket vagy videókat a munkáról, és hagyj megjegyzést ha szeretnél.</p>
            </div>

            <input ref={fileRef} type="file" accept="image/*,video/*" multiple capture="environment" style={{ display: 'none' }}
              onChange={e => handleUpload(e.target.files)} />

            {(media.length > 0 || uploading) && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, width: '100%', overflow: 'hidden' }}>
                <MediaGrid />
              </div>
            )}
            {media.length > 0 && <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', textAlign: 'center' }}>Koppints egy képre a megtekintéshez</span>}

            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
              style={{ width: '100%', height: 72, border: `2px dashed rgba(2,132,199,0.4)`, borderRadius: 20, background: uploading ? 'rgba(2,132,199,0.05)' : 'rgba(2,132,199,0.1)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: uploading ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              {uploading
                ? <><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }}><path d="M21 12a9 9 0 11-6.219-8.56"/></svg> Feltöltés…</>
                : <><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg> Fotók / videók hozzáadása</>
              }
            </button>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>Megjegyzés (opcionális)</span>
              <textarea maxLength={LIMIT.text} value={clientNote} onChange={e => setClientNote(e.target.value)}
                placeholder="Van valami, amit fontosnak tartasz megemlíteni?" rows={4}
                style={{ width: '100%', boxSizing: 'border-box', padding: '14px 16px', borderRadius: 20, border: 0, background: '#fff', fontSize: 16, fontWeight: 500, color: '#0E1116', lineHeight: 1.6, resize: 'none', outline: 'none', fontFamily: 'inherit' }} />
            </label>
          </div>
        )}

        {error && <div style={{ padding: '12px 16px', borderRadius: 16, background: 'rgba(239,68,68,0.15)', color: '#FCA5A5', fontSize: 14, fontWeight: 600 }}>{error}</div>}
        </div>
      </div>

      {/* Bottom CTA */}
      <div style={{ padding: `16px 20px calc(16px + env(safe-area-inset-bottom))`, background: `linear-gradient(to top, ${DEEP} 60%, transparent)` }}>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        {step === 0 && (
          <button onClick={() => setStep(1)}
            style={{ width: '100%', height: 60, border: 0, borderRadius: 30, background: ACCENT, color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            Kezdjük el
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        )}
        {step >= 1 && step <= questions.length && (
          <div style={{ display: 'flex', gap: 10 }}>
            {step > 1 && (
              <button onClick={() => setStep(s => s - 1)} style={{ flexShrink: 0, width: 60, height: 60, border: 0, borderRadius: 30, background: GLASS, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
              </button>
            )}
            <button onClick={handleNext}
              style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: ACCENT, color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              Következő
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </button>
          </div>
        )}
        {isMediaStep && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={() => setStep(s => s - 1)} style={{ flexShrink: 0, width: 60, height: 60, border: 0, borderRadius: 30, background: GLASS, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
            {!preview && (
              <button onClick={handleSubmit} disabled={submitting || uploading}
                style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: (submitting || uploading) ? 'rgba(2,132,199,0.5)' : ACCENT, color: '#fff', fontSize: 17, fontWeight: 700, cursor: (submitting || uploading) ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                {submitting ? 'Küldés…' : uploading ? 'Feltöltés folyamatban…' : 'Beküldés'}
                {!submitting && !uploading && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
              </button>
            )}
            {preview && (
              <div style={{ flex: 1, height: 60, borderRadius: 30, background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, color: 'rgba(255,255,255,0.35)' }}>
                Előnézet — beküldés nem elérhető
              </div>
            )}
          </div>
        )}
      </div>
      </div>

    </div>
    </div>
  );
}
