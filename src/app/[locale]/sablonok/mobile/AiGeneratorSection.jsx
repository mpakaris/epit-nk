'use client';

import { useState, useEffect, useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import Sheet from '@/components/mobile/Sheet';
import { apiFetch } from '@/lib/apiFetch';
import { QuoteGallerySheet } from './QuoteGallerySheet';

export function GenerateProgressSheet({ uploads, progressState, t }) {
  const [stepIdx, setStepIdx] = useState(0);
  const [history, setHistory] = useState([]);
  const isDone  = progressState === 'done';
  const isError = progressState === 'error';

  // Build steps once — uploads and t are stable for the lifetime of this component
  const steps = useMemo(() => {
    const trunc = (name, max = 30) => name.length > max ? name.slice(0, max - 1) + '…' : name;
    const result = [];
    for (const u of uploads) result.push({ label: t('progressAnalyse', { name: trunc(u.file_name) }), duration: 1300 });
    for (const u of uploads) result.push({ label: t('progressEmbed',   { name: trunc(u.file_name) }), duration: 1600 });
    result.push({ label: t('progressCross'),    duration: 10000 });
    result.push({ label: t('progressAssemble'), duration: 120000 });
    return result;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // uploads/t are stable at mount — intentionally empty deps

  useEffect(() => {
    if (isDone || isError) return;
    if (stepIdx >= steps.length - 1) return;
    const timer = setTimeout(() => {
      setHistory(prev => [...prev, steps[stepIdx]?.label].slice(-3));
      setStepIdx(prev => prev + 1);
    }, steps[stepIdx]?.duration || 2000);
    return () => clearTimeout(timer);
  }, [stepIdx, isDone, isError, steps]);

  const currentLabel = steps[stepIdx]?.label || t('progressAssemble');

  return (
    <>
      {/* Backdrop — not tappable to close */}
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(8,12,20,0.88)', zIndex: 500,
        backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }} />

      {/* Sheet panel */}
      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 501,
        background: '#0F1A2E', borderRadius: '32px 32px 0 0',
        paddingBottom: 'max(28px, env(safe-area-inset-bottom))',
        display: 'flex', flexDirection: 'column' }}>

        {/* Handle */}
        <div style={{ display: 'flex', justifyContent: 'center', padding: '14px 0 0' }}>
          <div style={{ width: 44, height: 5, borderRadius: 3, background: 'rgba(255,255,255,0.12)' }} />
        </div>

        {/* Body */}
        <div style={{ padding: '24px 24px 20px', display: 'flex', flexDirection: 'column', gap: 20, alignItems: 'center' }}>

          {/* Icon circle */}
          <div style={{ width: 72, height: 72, borderRadius: 36,
            background: isError ? 'rgba(220,38,38,0.15)' : isDone ? 'rgba(34,197,94,0.15)' : 'rgba(100,149,237,0.15)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            animation: (isDone || isError) ? 'none' : 'ai-pulse 2s ease-in-out infinite' }}>
            {isError ? (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
            ) : isDone ? (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#22C55E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 6L9 17l-5-5"/>
              </svg>
            ) : (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#6495ED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2l1.6 4.8H18l-3.6 2.8 1.4 4.4L12 11.6 8.2 14l1.4-4.4L6 6.8h4.4z"/>
                <circle cx="12" cy="20" r="1.5" fill="#6495ED" stroke="none"/>
              </svg>
            )}
          </div>

          {/* Title + subtitle */}
          <div style={{ textAlign: 'center' }}>
            <h2 style={{ margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif",
              fontSize: 24, fontWeight: 700, color: '#fff', letterSpacing: '-0.02em' }}>
              {isError ? t('progressErrorTitle') : isDone ? t('progressDoneTitle') : t('progressTitle')}
            </h2>
            {!isDone && !isError && (
              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'rgba(255,255,255,0.45)' }}>
                {t('progressSubtitle')}
              </p>
            )}
          </div>

          {/* Step log — only during active processing */}
          {!isDone && !isError && (
            <div style={{ width: '100%', background: 'rgba(255,255,255,0.05)',
              borderRadius: 16, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {history.slice(-2).map((label, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: 0.3 }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6B9E9A" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M20 6L9 17l-5-5"/>
                  </svg>
                  <span style={{ fontSize: 11, color: '#B0C8D0', fontWeight: 600 }}>{label}</span>
                </div>
              ))}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6495ED" strokeWidth="2.2" strokeLinecap="round"
                  style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} aria-hidden="true">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
                <span style={{ fontSize: 13, color: '#E8F0FF', fontWeight: 700 }}>{currentLabel}</span>
              </div>
            </div>
          )}
        </div>

        {/* Warning bar — only during active processing */}
        {!isDone && !isError && (
          <div style={{ margin: '0 20px 4px', padding: '12px 16px',
            background: 'rgba(234,179,8,0.10)', borderRadius: 14,
            display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#EAB308" strokeWidth="2.2"
              strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            <span style={{ fontSize: 12, color: '#EAB308', fontWeight: 600, lineHeight: 1.5 }}>
              {t('progressWarning')}
            </span>
          </div>
        )}
      </div>
    </>
  );
}

export function AiGeneratorSection({ t, onGenerated, canUseAI = true, used = false }) {
  const [galleryOpen,       setGalleryOpen]       = useState(false);
  const [generating,        setGenerating]        = useState(false);
  const [generatingUploads, setGeneratingUploads] = useState([]);
  const [progressState,     setProgressState]     = useState('working');
  const [galleryError,      setGalleryError]      = useState('');
  const [aiUpgradeOpen,     setAiUpgradeOpen]     = useState(false);
  const { isDemoMode } = useApp();

  const handleStartGenerate = async (uploads) => {
    setGeneratingUploads(uploads);
    setGalleryOpen(false);
    setGenerating(true);
    setProgressState('working');
    setGalleryError('');
    try {
      const res = await apiFetch('/api/uploaded-quotes/generate-templates', { quiet: true, method: 'POST' });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || t('offerUploadError')); }
      const { templates } = await res.json();
      setProgressState('done');
      await new Promise(r => setTimeout(r, 1800));
      onGenerated?.(templates || []);
    } catch (err) {
      setProgressState('error');
      await new Promise(r => setTimeout(r, 2200));
      setGalleryError(err.message || t('offerUploadError'));
      setGalleryOpen(true);
    } finally {
      setGenerating(false);
      setProgressState('working');
    }
  };

  return (
    <>
      {/* Entry button */}
      <button
        type="button"
        onClick={() => { if (!canUseAI || used) { setAiUpgradeOpen(true); return; } setGalleryError(''); setGalleryOpen(true); }}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px',
          background: '#1E3A5F', borderRadius: 20, border: 0, cursor: 'pointer', textAlign: 'left',
          boxShadow: '0 4px 16px rgba(0,0,0,0.3)' }}
      >
        <div style={{ width: 38, height: 38, borderRadius: 19, background: 'rgba(255,255,255,0.14)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2l1.6 4.8H18l-3.6 2.8 1.4 4.4L12 11.6 8.2 14l1.4-4.4L6 6.8h4.4z"/>
            <circle cx="12" cy="20" r="1.5" fill="#fff" stroke="none"/>
          </svg>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span style={{ fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, color: '#fff', letterSpacing: '-0.02em' }}>
              {t('galleryOpenBtn')}
            </span>
            <span style={{ height: 18, padding: '0 7px', borderRadius: 9, background: '#C4860A', color: '#fff',
              fontSize: 10, fontWeight: 800, letterSpacing: '0.05em', display: 'inline-flex', alignItems: 'center' }}>
              {t('offerUploadBeta')}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)', marginTop: 2 }}>
            {t('galleryOpenSubtitle')}
          </div>
        </div>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M9 18l6-6-6-6"/>
        </svg>
      </button>

      {galleryOpen && (
        <QuoteGallerySheet
          onClose={() => setGalleryOpen(false)}
          onStartGenerate={handleStartGenerate}
          initialError={galleryError}
          t={t}
        />
      )}

      {generating && (
        <GenerateProgressSheet
          uploads={generatingUploads}
          progressState={progressState}
          t={t}
        />
      )}

      {aiUpgradeOpen && (
        <Sheet isOpen onClose={() => setAiUpgradeOpen(false)} title={used ? t('aiUsedTitle') : t('aiUpgradeTitle')}>
          <p style={{ margin: '0 0 16px', fontSize: 14, color: '#5A5F68', lineHeight: 1.6 }}>{used ? t('aiUsedBody') : t('aiUpgradeBody')}</p>
          <a
            href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'}
            onClick={() => setAiUpgradeOpen(false)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 60, borderRadius: 30, background: 'var(--m-ink, #0E1116)', color: '#fff', fontSize: 15, fontWeight: 800, textDecoration: 'none' }}
          >
            {t('addTmplUpgradeCta')}
          </a>
        </Sheet>
      )}
    </>
  );
}
