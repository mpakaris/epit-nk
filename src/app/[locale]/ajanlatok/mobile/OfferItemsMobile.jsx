'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { formatMoney } from '@/lib/constants';
import AudioRecorder from '@/components/AudioRecorder';
import { ReadOnlyUpgradeMobileProvider } from '@/context/ReadOnlyUpgradeContext';
import { useReadOnlyUpgrade } from '@/hooks/useReadOnlyUpgrade';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { TYPE_META } from '@/components/mobile/itemTypeUi';
import { EntryRow } from './EntryRow';
export { EntryRow, SwipeToDismiss } from './EntryRow';
import { OfferItemSheet, OFFER_BG, TYPE_ORDER } from './OfferItemSheet';
export { OfferItemSheet, OFFER_BG, OFFER_INK, TYPE_ORDER } from './OfferItemSheet';

const OFFER_DEEP = '#1C1038';

// Colors identical to survey's ItemsMobile — shared design system

// ─── Main component ─────────────────────────────────────────────────────────────
function OfferItemsMobileInner() {
  const { id: quoteId, sectionId } = useParams();
  const router       = useRouter();
  const searchParams = useSearchParams();
  const autoTriggered = useRef(false);
  const t  = useTranslations('quotes');
  const tS = useTranslations('surveyDetail');
  const tM = useTranslations('mobilePods');
  const tc = useTranslations('common');
  const { currentUser, isDemoMode, userCurrency, quotes = [], refreshSupabaseData } = useApp();
  const quote = quotes.find(q => q.id === quoteId);
  const quoteTitle = quote?.title || '';
  const isReadOnly = !!quote?.is_read_only;
  const { openUpgrade } = useReadOnlyUpgrade();

  const p = (path) => isDemoMode ? `/demo${path}` : path;

  const [sectionName,  setSectionName]  = useState('');
  const [entries,      setEntries]      = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [addSheet,     setAddSheet]     = useState(null);
  const [anySheet,     setAnySheet]     = useState(false);
  const [alertMsg,     setAlertMsg]     = useState('');
  const [aiStatus,      setAiStatus]      = useState('idle'); // idle|generating|done|error
  const [genError,      setGenError]      = useState('');
  const [promptOpen,      setPromptOpen]      = useState(false);
  const [promptText,      setPromptText]      = useState('');
  const [promptMicTrig,   setPromptMicTrig]   = useState(0);
  const [promptLabourOnly,setPromptLabourOnly]= useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/quotes/${quoteId}/sections`);
      if (res.ok) {
        const data = await res.json();
        const sec  = (data.sections || []).find(s => s.id === sectionId);
        if (sec) { setSectionName(sec.name || ''); setEntries(sec.entries || []); }
      }
    } catch {}
  }, [quoteId, sectionId]);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  // Open add sheet immediately on mount if ?mode=add — data loads in background
  useEffect(() => {
    if (searchParams?.get('mode') === 'add' && !autoTriggered.current) {
      autoTriggered.current = true;
      setAddSheet({ mode: 'add' });
      setAnySheet(true);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const closeSheet = useCallback(() => {
    setAddSheet(null);
    setPromptOpen(false);
    setAnySheet(false);
  }, []);
  const openAdd  = ()      => { if (isReadOnly) { openUpgrade(); return; } setAddSheet({ mode: 'add' }); setAnySheet(true); };
  const openEdit = (entry) => { if (isReadOnly) { openUpgrade(); return; } setAddSheet({ mode: 'edit', entry }); setAnySheet(true); };

  const handleGenerateFromText = useCallback(async (text) => {
    if (!text.trim()) return;
    if (isReadOnly) { openUpgrade(); return; }
    setAiStatus('generating');
    setGenError('');
    setPromptOpen(false);
    setAnySheet(false);
    setPromptText('');
    try {
      const res = await apiFetch(`/api/quotes/${quoteId}/sections/${sectionId}/generate-entries`, { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: text.trim(), labourOnly: promptLabourOnly }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || t('errorUnknown'));
      }
      const { entries: generated } = await res.json();
      if (generated?.length) {
        await Promise.allSettled(generated.map(e =>
          apiFetch(`/api/quotes/${quoteId}/entries`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              entry_type:                e.entry_type,
              work_description:          e.work_description,
              quantity:                  e.quantity,
              unit:                      e.unit,
              unit_price:                e.unit_price,
              amount_huf:                (e.quantity && e.unit_price) ? Math.round(e.quantity * e.unit_price) : (e.flat_amount || 0),
              notes:                     e.notes || null,
              pricing_product_id:        e.pricing_product_id        ?? null,
              pricing_product_name:      e.pricing_product_name      ?? null,
              pricing_product_url:       e.pricing_product_url       ?? null,
              pricing_product_image_url: e.pricing_product_image_url ?? null,
              quote_id:                  quoteId,
              section_id:                sectionId,
              user_id:                   currentUser?.id,
            }),
          })
        ));
      }
      await refresh();
      refreshSupabaseData?.();
      setAiStatus('done');
      setTimeout(() => setAiStatus('idle'), 3000);
    } catch (err) {
      setGenError(err.message || t('errorUnknown'));
      setAiStatus('error');
    }
  }, [quoteId, sectionId, isReadOnly, openUpgrade, t, refresh, refreshSupabaseData, currentUser]);

  // Mic inside the combined sheet appends to textarea
  const handlePromptTranscript = useCallback((text) => {
    setPromptText(prev => prev ? prev + ' ' + text : text);
  }, []);

  const handleSaveEntry = async (fields) => {
    if (isReadOnly) { openUpgrade(); throw new Error('read_only'); }
    try {
      if (addSheet?.mode === 'edit') {
        const res = await apiFetch(`/api/quotes/${quoteId}/entries/${addSheet.entry.id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
        });
        if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || t('errorUnknown')); }
      } else {
        const res = await apiFetch(`/api/quotes/${quoteId}/entries`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...fields, quote_id: quoteId, section_id: sectionId, user_id: currentUser?.id }),
        });
        if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || t('errorUnknown')); }
      }
      await refresh();
      refreshSupabaseData?.();
    } catch (err) {
      setAlertMsg(err.message || t('errorUnknown'));
      throw err;
    }
  };

  const handleDeleteEntry = async () => {
    if (!addSheet?.entry?.id) return;
    const res = await apiFetch(`/api/quotes/${quoteId}/entries/${addSheet.entry.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setAlertMsg(d.error || t('errorUnknown'));
      throw new Error(d.error || t('errorUnknown'));
    }
    await refresh();
    refreshSupabaseData?.();
  };

  const grouped = TYPE_ORDER
    .map(type => ({ type, items: entries.filter(e => e.entry_type === type) }))
    .filter(g => g.items.length > 0);

  const [openPods, setOpenPods] = useState(() =>
    Object.fromEntries(TYPE_ORDER.map(t => [t, true]))
  );
  const togglePod = (type) => setOpenPods(prev => ({ ...prev, [type]: !prev[type] }));

  const total = entries.reduce((s, e) => s + Number(e.amount_huf || 0), 0);

  const TYPE_LABELS = {
    material: tS('itemsTypeAnyag'), labour: tS('itemsTypeMunkadij'),
    equipment: tS('itemsTypeEszkozberles'), transport: tS('itemsTypeSzallitas'), other: tS('itemsTypeEgyeb'),
  };

  return (
    <div className="pod-screen-dark m-screen-2" style={{ background: OFFER_DEEP }}>

      <div className="m-scroll" style={{ boxSizing: 'border-box', paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)', background: 'var(--m-canvas)' }}>

        {alertMsg && (
          <div style={{ position: 'sticky', top: 0, zIndex: 15, padding: '10px 16px', background: '#FDECEC', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#B71C1C' }}>{alertMsg}</span>
            <button type="button" onClick={() => setAlertMsg('')} style={{ width: 32, height: 32, border: 0, borderRadius: 16, background: 'rgba(183,28,28,0.1)', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </div>
        )}

        {/* Header */}
        <header style={{ position: 'relative', overflow: 'hidden', background: OFFER_BG, borderRadius: '0 0 32px 32px', padding: 'max(18px, env(safe-area-inset-top)) 16px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.10)', pointerEvents: 'none' }} />
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 12 }}>
            <button type="button" onClick={() => router.push(p(`/ajanlatok/${quoteId}`))} aria-label={t('back')}
              style={{ flexShrink: 0, width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
            {quoteTitle && (
              <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: 'rgba(255,255,255,0.92)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {quoteTitle}
              </span>
            )}
          </div>
          <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' }}>
            {t('items')}
          </span>
          <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {loading
              ? <span style={{ background: 'rgba(255,255,255,0.15)', borderRadius: 8, display: 'block', height: 32, width: 180, animation: 'pulse 1.4s infinite' }} />
              : sectionName || '—'}
          </h1>
          {entries.length > 0 && (
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ height: 28, padding: '0 12px', borderRadius: 14, fontSize: 13, fontWeight: 700, background: 'rgba(255,255,255,0.22)', color: '#fff', display: 'inline-flex', alignItems: 'center' }}>
                {tM('roomItemsBtn', { count: entries.length })}
              </span>
              {total > 0 && (
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, color: '#fff' }}>
                  {formatMoney(total, userCurrency)}
                </span>
              )}
            </div>
          )}
        </header>

        {/* Body */}
        <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* AI status bar */}
          {aiStatus !== 'idle' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ padding: '12px 16px', borderRadius: 20, background: aiStatus === 'error' ? '#FDECEC' : aiStatus === 'done' ? '#E7F4EC' : 'rgba(109,63,209,0.2)', border: `1px solid ${aiStatus === 'error' ? '#FECACA' : aiStatus === 'done' ? '#A7F3D0' : 'rgba(109,63,209,0.4)'}`, display: 'flex', alignItems: 'center', gap: 10 }}>
                {aiStatus === 'generating' && (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite', flexShrink: 0, color: OFFER_BG }}>
                    <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0" opacity=".25"/><path d="M21 12a9 9 0 00-9-9"/>
                  </svg>
                )}
                {aiStatus === 'done' && (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#14532D" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                    <path d="M5 12l5 5 9-10"/>
                  </svg>
                )}
                <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: aiStatus === 'error' ? '#B71C1C' : aiStatus === 'done' ? '#14532D' : '#EDE7FB' }}>
                  {aiStatus === 'generating' && tM('itemsAiWorking')}
                  {aiStatus === 'done'       && tM('itemsAiDone')}
                  {aiStatus === 'error'      && (genError || tM('itemsAiError'))}
                </span>
                {aiStatus === 'error' && (
                  <button type="button" onClick={() => setAiStatus('idle')} style={{ height: 36, padding: '0 12px', border: 0, borderRadius: 18, background: '#fff', color: '#B71C1C', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                    {tM('itemsRetry')}
                  </button>
                )}
              </div>
              {aiStatus === 'generating' && (
                <div style={{ background: '#FFF3E0', border: '1.5px solid #F59E0B', borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
                    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                    <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
                  </svg>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#78350F', lineHeight: 1.5 }}>{tM('aiDisclaimer')}</span>
                </div>
              )}
            </div>
          )}

          {grouped.map(({ type, items }) => {
            const m       = TYPE_META[type] || TYPE_META.other;
            const isOpen  = !!openPods[type];
            const subTotal = items.reduce((s, e) => s + Number(e.amount_huf || 0), 0);
            return (
              <section key={type} style={{ background: m.dark, borderRadius: 26, overflow: 'hidden', boxShadow: `inset 0 1px 0 rgba(255,255,255,0.12), 0 16px 26px -14px rgba(0,0,0,0.7)` }}>
                <button
                  type="button"
                  onClick={() => togglePod(type)}
                  aria-expanded={isOpen}
                  style={{ width: '100%', minHeight: 68, boxSizing: 'border-box', padding: '12px 16px', border: 0, background: 'transparent', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', height: 28, padding: '0 12px', borderRadius: 14, background: '#fff', color: '#1a1d23', fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
                    {TYPE_LABELS[type]}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.7)', flexShrink: 0 }}>
                    {items.length}×
                  </span>
                  <span style={{ flex: 1 }} />
                  {subTotal > 0 && (
                    <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.01em', fontSize: 17, color: '#fff', flexShrink: 0 }}>
                      {formatMoney(subTotal, userCurrency)}
                    </span>
                  )}
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, transition: 'transform .2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </button>
                {isOpen && (
                  <div style={{ margin: '0 10px 10px', borderRadius: 18, background: '#fff', overflow: 'hidden', padding: '0 12px 4px' }}>
                    {items.map(entry => (
                      <EntryRow key={entry.id} entry={entry} onEdit={openEdit} userCurrency={userCurrency} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
          {entries.length === 0 && !loading && (
            <div style={{ padding: '32px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
              <span style={{ fontSize: 18, fontWeight: 700, color: '#fff' }}>{t('noItems')}</span>
              <span style={{ fontSize: 14, fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>{t('entryItem')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom action bar */}
      {!anySheet && (
        <div style={{ position: 'fixed', zIndex: 20, left: 0, right: 0, bottom: 0, boxSizing: 'border-box', padding: `24px 16px calc(16px + env(safe-area-inset-bottom))`, background: `linear-gradient(to top, ${OFFER_DEEP} 65%, rgba(0,0,0,0))`, display: 'flex', gap: 10 }}>
          {/* Combined text + mic button — opens the "Munkák leírása" sheet */}
          <button
            type="button"
            onClick={() => { if (isReadOnly) { openUpgrade(); return; } setPromptOpen(true); setAnySheet(true); }}
            disabled={aiStatus === 'generating'}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: '#fff', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, cursor: aiStatus === 'generating' ? 'default' : 'pointer', boxShadow: '0 10px 22px -10px rgba(14,17,22,0.4)', opacity: aiStatus === 'generating' ? 0.5 : 1, fontSize: 15, fontWeight: 700 }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
            {tM('roomDescribeWork')}
          </button>
          {/* Manual add button */}
          <button
            type="button"
            onClick={openAdd}
            aria-label={tS('itemsAddBtn')}
            style={{ flexShrink: 0, width: 60, height: 60, border: 0, borderRadius: 30, background: OFFER_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 10px 22px -10px rgba(109,63,209,0.6)' }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        </div>
      )}

      {/* Add / Edit sheet */}
      {addSheet && (
        <OfferItemSheet
          initial={addSheet.mode === 'edit' ? addSheet.entry : (addSheet.prefill || null)}
          onSave={handleSaveEntry}
          onDelete={handleDeleteEntry}
          onClose={closeSheet}
          t={t} tS={tS} tc={tc}
          userCurrency={userCurrency}
        />
      )}

      {/* AI generating overlay — full-screen, non-dismissable */}
      {aiStatus === 'generating' && (
        <Sheet ariaLabel={tM('itemsAiWorking')} height="88svh" zIndex={300}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, padding: '0 24px' }}>
            <div style={{ position: 'relative', width: 100, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'rgba(109,63,209,0.15)', animation: 'ai-ring 1.6s ease-in-out infinite' }} />
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: OFFER_BG, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 26, fontWeight: 700, color: '#0E1116', lineHeight: 1.1 }}>
                {tM('itemsAiWorking')}
              </span>
              <div style={{ background: '#FFF3E0', border: '1.5px solid #F59E0B', borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-start', maxWidth: 320, width: '100%', boxSizing: 'border-box' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
                  <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                  <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
                </svg>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#78350F', lineHeight: 1.5, textAlign: 'left' }}>{tM('aiDisclaimer')}</span>
              </div>
            </div>
          </div>
          <style>{`@keyframes ai-ring{0%,100%{transform:scale(1);opacity:.6}50%{transform:scale(1.35);opacity:.15}}`}</style>
        </Sheet>
      )}

      {/* Combined text + mic sheet — "Munkák leírása" */}
      {promptOpen && (
        <Sheet
          onClose={closeSheet}
          ariaLabel={tM('roomDescribeWork')}
          maxHeight="92svh"
          footer={
            <button
              type="button"
              onClick={() => handleGenerateFromText(promptText)}
              disabled={!promptText.trim()}
              style={{ width: '100%', height: 60, border: 0, borderRadius: 30, background: promptText.trim() ? OFFER_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: promptText.trim() ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
              {tM('itemsTextGenerateBtn')}
            </button>
          }
        >
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>
            {tM('roomDescribeWork')}
          </span>
          <span style={{ fontSize: 14, color: '#5A5F68', lineHeight: 1.5 }}>
            {tM('itemsTextInputPlaceholder')}
          </span>
          <div style={{ position: 'relative' }}>
            <textarea maxLength={LIMIT.prompt}
              autoFocus
              value={promptText}
              onChange={e => setPromptText(e.target.value)}
              placeholder={tM('itemsTextInputPlaceholder')}
              style={{ width: '100%', boxSizing: 'border-box', padding: '16px 64px 16px 18px', borderRadius: 18, border: 0, background: '#fff', fontSize: 16, fontWeight: 500, color: '#0E1116', lineHeight: 1.65, resize: 'none', outline: 'none', fontFamily: "'Plus Jakarta Sans', sans-serif", minHeight: 'calc(var(--vvh, 92svh) - 340px)', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 8px 16px -12px rgba(14,17,22,0.4)' }}
            />
            <button
              type="button"
              onClick={() => setPromptMicTrig(c => c + 1)}
              aria-label={tM('itemsDictateBtn')}
              style={{ position: 'absolute', right: 10, bottom: 10, width: 44, height: 44, border: 0, borderRadius: 22, background: OFFER_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
            </button>
          </div>
          <AudioRecorder
            hideTriggerButton
            externalTrigger={promptMicTrig}
            onTranscript={handlePromptTranscript}
            onError={() => {}}
            hint={sectionName ? `Ez a „${sectionName}" szakasz tételeinek felvétele.` : undefined}
          />
          <button
            type="button"
            onClick={() => setPromptLabourOnly(p => !p)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left' }}
          >
            <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>
              {promptLabourOnly ? tM('labourOnlyLabel') : tM('labourAndMaterialLabel')}
            </span>
            <div style={{ width: 48, height: 28, borderRadius: 14, background: promptLabourOnly ? OFFER_BG : '#D1D5DB', flexShrink: 0, position: 'relative', transition: 'background 0.2s' }}>
              <div style={{ position: 'absolute', top: 4, left: promptLabourOnly ? 24 : 4, width: 20, height: 20, borderRadius: 10, background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' }} />
            </div>
          </button>
        </Sheet>
      )}

      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}} @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

export default function OfferItemsMobile() {
  return <ReadOnlyUpgradeMobileProvider><OfferItemsMobileInner /></ReadOnlyUpgradeMobileProvider>;
}
