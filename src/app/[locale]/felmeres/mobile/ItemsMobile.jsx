'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import useConfirmDelete from '@/components/mobile/useConfirmDelete';
import { useApp } from '@/context/AppContext';
import { ReadOnlyUpgradeMobileProvider } from '@/context/ReadOnlyUpgradeContext';
import { useReadOnlyUpgrade } from '@/hooks/useReadOnlyUpgrade';
import AudioRecorder from '@/components/AudioRecorder';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import Sheet from '@/components/mobile/Sheet';
import { apiFetch } from '@/lib/apiFetch';
import { TYPE_META } from '@/components/mobile/itemTypeUi';
import { ItemRow, PendingItemRow, inferType } from './ItemRows';
export { SwipeToDismiss } from './ItemRows';
import { ItemSheet, SURVEY_INK, TYPE_ORDER } from './ItemSheet';
export { ItemSheet } from './ItemSheet';
import { TemplatePickerSheet } from './TemplatePickerSheet';
export { TemplatePickerSheet } from './TemplatePickerSheet';
import { SURVEY_BG } from './surveyItemShared';

const SURVEY_DEEP = '#06302C';

// ── Type chip ──────────────────────────────────────────────────────────────────

// ── Type icons ────────────────────────────────────────────────────────────────

// ── Shared product sub-card ────────────────────────────────────────────────────

// ── Item card (confirmed list) ─────────────────────────────────────────────────

// ── Swipe-to-dismiss wrapper ───────────────────────────────────────────────────

// ── Pending item row (AI suggestion, not yet confirmed) ────────────────────────

// ── Add / Edit sheet ───────────────────────────────────────────────────────────

// ── Template Picker Sheet ──────────────────────────────────────────────────────

// ── Main component ─────────────────────────────────────────────────────────────

function ItemsMobileInner() {
  const { id: surveyId, entryId } = useParams();
  const router       = useRouter();
  const searchParams = useSearchParams();
  const tM           = useTranslations('mobilePods');
  const tS           = useTranslations('surveyDetail');
  const tc           = useTranslations('common');
  const { askDelete, confirmDialog } = useConfirmDelete();

  const {
    loading, dataReady, surveys,
    surveyEntriesBySurvey, surveyItemsBySurvey,
    fetchSurveyMedia,
    createSurveyItem, updateSurveyItem, deleteSurveyItem,
    generateSurveyEntryItems, updateSurveyEntry, 
  } = useApp();
  const { allowed: canUseTemplates } = useFeatureGate('templates_manual');

  const p = (path) => path;

  const [aiStatus,     setAiStatus]     = useState('idle'); // idle|filling|generating|done|error
  const [genError,     setGenError]     = useState('');
  const [addSheet,      setAddSheet]      = useState(null); // null | { mode:'add' } | { mode:'edit', item }
  const [delConfirm,    setDelConfirm]    = useState(null); // item to delete
  const [anySheet,      setAnySheet]      = useState(false);
  const [contextMenu,   setContextMenu]   = useState(false);
  const [templatePicker, setTemplatePicker] = useState(false);
  const [audioTrigger, setAudioTrigger] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const autoTriggered = useRef(false);

  // Derive items
  const survey  = surveys?.find(s => s.id === surveyId);
  const isReadOnly = !!survey?.is_read_only;
  const { openUpgrade } = useReadOnlyUpgrade();
  const entries = surveyEntriesBySurvey[surveyId] || [];
  const entry   = entries.find(e => e.id === entryId);
  const allItems    = (surveyItemsBySurvey[surveyId] || []).filter(i => i.entry_id === entryId);
  const confirmed   = allItems.filter(i => i.is_confirmed);
  const suggestions = allItems.filter(i => !i.is_confirmed);

  // Holistic flat list sorted by sort_order — used when pending items exist
  const holisticItems = [...allItems].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  const grouped = TYPE_ORDER
    .map(type => ({ type, items: confirmed.filter(i => inferType(i) === type) }))
    .filter(g => g.items.length > 0);

  const [openPods, setOpenPods] = useState({});
  const togglePod = (type) => setOpenPods(prev => ({ ...prev, [type]: !prev[type] }));

  // Pin body background to dark so the status-bar area never flashes light
  useEffect(() => {
    const prev = document.body.style.background;
    document.body.style.background = SURVEY_DEEP;
    return () => { document.body.style.background = prev; };
  }, []);

  // On direct page load, entries/items may not be in cache yet — fetch them
  const fetchedRef = useRef(false);
  useEffect(() => {
    if (!dataReady || fetchedRef.current) return;
    if (surveyEntriesBySurvey[surveyId] !== undefined) return; // already loaded
    fetchedRef.current = true;
    setDetailLoading(true);
    fetchSurveyMedia(surveyId).catch(() => {}).finally(() => setDetailLoading(false));
  }, [dataReady, surveyId, surveyEntriesBySurvey, fetchSurveyMedia]);

  // Auto-trigger from ?mode= param
  useEffect(() => {
    if (!dataReady || autoTriggered.current || !entry) return;
    autoTriggered.current = true;
    const mode = searchParams?.get('mode');
    if (mode === 'dictate') setAudioTrigger(1);
    else if (mode === 'ai') handleGenerateDirect();
    else if (mode === 'add') { setAddSheet({ mode: 'add' }); setAnySheet(true); }
  }, [dataReady, entry]);

  const closeSheet = useCallback(() => {
    setAddSheet(null);
    setDelConfirm(null);
    setContextMenu(false);
    setTemplatePicker(false);
    setAnySheet(false);
  }, []);
  const openAdd    = () => { if (isReadOnly) { openUpgrade(); return; } setAddSheet({ mode: 'add' });  setAnySheet(true); };
  const openEdit   = (item) => { if (isReadOnly) { openUpgrade(); return; } setAddSheet({ mode: 'edit', item }); setAnySheet(true); };
  const openContextMenu = () => { setContextMenu(true); setAnySheet(true); };
  const openTemplatePicker = () => { if (isReadOnly) { openUpgrade(); return; } if (!canUseTemplates) { openUpgrade(); return; } setContextMenu(false); setTemplatePicker(true); setAnySheet(true); };

  const handleApplyTemplateEntries = async (entries) => {
    if (isReadOnly) { openUpgrade(); return; }
    await Promise.allSettled(
      entries.map(e => createSurveyItem(surveyId, {
        entry_id: entryId,
        description: e.name,
        entry_type: e.entry_type,
        quantity: e.qty_rate || null,
        unit: e.unit || null,
        suggested_unit_price_huf: e.suggested_price_huf ?? null,
        suggested_price_huf: (e.qty_rate && e.suggested_price_huf) ? Math.round(e.qty_rate * e.suggested_price_huf) : (e.suggested_price_huf ?? null),
        source: 'manual',
        is_confirmed: true,
        from_template: true,
      }).catch(() => {}))
    );
  };

  // AI generate without dictation
  const handleGenerateDirect = async () => {
    if (isReadOnly) { openUpgrade(); return; }
    setAiStatus('generating'); setGenError('');
    try {
      await generateSurveyEntryItems(surveyId, entryId);
      setAiStatus('done');
      setTimeout(() => setAiStatus('idle'), 3000);
    } catch (e) {
      setGenError(e.message || tM('itemsAiError'));
      setAiStatus('error');
    }
  };

  // After AudioRecorder gives us a transcript
  const handleTranscript = async (text) => {
    if (isReadOnly) { openUpgrade(); return; }
    setAiStatus('filling'); setGenError('');
    let description = text;
    const extraFields = {};
    try {
      const res = await apiFetch(`/api/surveys/${surveyId}/entries/${entryId}/fill-entry`, { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: text }),
      });
      if (res.ok) {
        const data = await res.json();
        const f = data.fields || {};
        if (f.width_m      != null) extraFields.width_m      = f.width_m;
        if (f.length_m     != null) extraFields.length_m     = f.length_m;
        if (f.height_m     != null) extraFields.height_m     = f.height_m;
        if (f.window_count != null) extraFields.window_count = f.window_count;
        if (f.door_count   != null) extraFields.door_count   = f.door_count;
        if (f.description)           description              = f.description;
      }
    } catch {}

    setAiStatus('generating');
    try {
      const existing = (entry?.description || '').trim();
      const merged   = existing ? existing + '\n\n' + description : description;
      if (Object.keys(extraFields).length > 0 || description !== text) {
        await updateSurveyEntry(surveyId, entryId, { description: merged, ...extraFields });
      }
      await generateSurveyEntryItems(surveyId, entryId);
      setAiStatus('done');
      setTimeout(() => setAiStatus('idle'), 3000);
    } catch (e) {
      setGenError(e.message || tM('itemsAiError'));
      setAiStatus('error');
    }
  };

  const handleAcceptAll = async () => {
    if (isReadOnly) { openUpgrade(); return; }
    await Promise.allSettled(
      suggestions.map(i => updateSurveyItem(surveyId, i.id, { is_confirmed: true }).catch(() => {}))
    );
  };

  const rejectAll = async () => {
    await Promise.allSettled(
      suggestions.map(i => deleteSurveyItem(surveyId, i.id).catch(() => {}))
    );
  };

  const handleRejectAll = () => {
    if (isReadOnly) { openUpgrade(); return; }
    askDelete(rejectAll, { message: tM('rejectAllConfirm', { count: suggestions.length }) });
  };

  const handleRejectOne = (item) => {
    if (isReadOnly) { openUpgrade(); return; }
    askDelete(() => deleteSurveyItem(surveyId, item.id), { name: item.description });
  };

  const handleSaveItem = async (fields) => {
    if (addSheet?.mode === 'edit') {
      await updateSurveyItem(surveyId, addSheet.item.id, fields);
    } else {
      await createSurveyItem(surveyId, { entry_id: entryId, ...fields, source: 'manual', is_confirmed: true });
    }
  };

  const handleDeleteItem = async () => {
    if (addSheet?.mode === 'edit') {
      await deleteSurveyItem(surveyId, addSheet.item.id);
    }
  };

  if (loading || !dataReady || detailLoading) return (
    <div className="pod-screen-dark m-screen-2" style={{ background: SURVEY_DEEP }}>
      <div style={{ height: 140, background: SURVEY_BG, borderRadius: '0 0 32px 32px', opacity: 0.7, animation: 'pulse 1.5s ease-in-out infinite' }} />
      <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {[56, 56, 76, 76, 76].map((h, i) => (
          <div key={i} style={{ height: h, borderRadius: 22, background: 'rgba(255,255,255,0.09)', animation: 'pulse 1.5s ease-in-out infinite', animationDelay: `${i * 80}ms` }} />
        ))}
      </div>
    </div>
  );

  const TYPE_LABELS = {
    material:  tS('itemsTypeAnyag'),
    labour:    tS('itemsTypeMunkadij'),
    equipment: tS('itemsTypeEszkozberles'),
    transport: tS('itemsTypeSzallitas'),
    other:     tS('itemsTypeEgyeb'),
  };

  const isBusy = aiStatus === 'filling' || aiStatus === 'generating';

  return (
    <div className="pod-screen-dark m-screen-2" style={{ background: SURVEY_DEEP }}>

      {/* AudioRecorder — hidden trigger only; opens its own Modal */}
      <div style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} aria-hidden="true">
        <AudioRecorder
          size="sm"
          disabled={isBusy}
          externalTrigger={audioTrigger}
          hasContent={!!(entry?.description || '').trim()}
          onTranscript={handleTranscript}
          onError={msg => { setGenError(msg); setAiStatus('error'); }}
          hideTriggerButton={true}
          hint={entry ? `Ez a „${entry.name}" szoba felmérése. Mondd el a méreteket, ablakokat, ajtókat és az elvégzendő munkákat.` : undefined}
        />
      </div>

      {/* Scroll container */}
      <div className="m-scroll" style={{ boxSizing: 'border-box', paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)', background: 'var(--m-canvas)' }}>

        {/* ── Header ── */}
        <header style={{ position: 'relative', overflow: 'hidden', background: SURVEY_BG, borderRadius: '0 0 32px 32px', padding: 'max(18px, env(safe-area-inset-top)) 16px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.10)', pointerEvents: 'none' }} />

          {/* Top row */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button
              type="button"
              onClick={() => router.push(p(`/felmeres/${surveyId}`))}
              aria-label={tc('back')}
              style={{ width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
            {survey?.title && (
              <span style={{ fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.85)', maxWidth: '60%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {survey.title}
              </span>
            )}
            <button
              type="button"
              onClick={openContextMenu}
              aria-label={tM('itemsContextMenuTitle')}
              style={{ width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/>
              </svg>
            </button>
          </div>

          {/* Kicker */}
          <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' }}>
            {tM('itemsKicker')}
          </span>

          {/* Room name */}
          <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {entry?.name || '—'}
          </h1>

          {/* Badge row */}
          <div style={{ position: 'relative', display: 'flex', gap: 8 }}>
            {allItems.length > 0 && (
              <span style={{ height: 28, padding: '0 12px', borderRadius: 14, fontSize: 13, fontWeight: 700, background: 'rgba(255,255,255,0.22)', color: '#fff', display: 'inline-flex', alignItems: 'center' }}>
                {tM('roomItemsBtn', { count: allItems.length })}
              </span>
            )}
            {suggestions.length > 0 && (
              <span style={{ height: 28, padding: '0 12px', borderRadius: 14, fontSize: 13, fontWeight: 700, background: 'rgba(255,255,255,0.14)', color: '#D9F2EE', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
                {suggestions.length} {tM('itemsSuggestionBadge')}
              </span>
            )}
          </div>
        </header>

        {/* ── Body ── */}
        <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* AI status bar */}
          {aiStatus !== 'idle' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ padding: '12px 16px', borderRadius: 20, background: aiStatus === 'error' ? '#FDECEC' : aiStatus === 'done' ? '#E7F4EC' : 'rgba(10,127,114,0.2)', border: `1px solid ${aiStatus === 'error' ? '#FECACA' : aiStatus === 'done' ? '#A7F3D0' : 'rgba(10,127,114,0.4)'}`, display: 'flex', alignItems: 'center', gap: 10 }}>
              {isBusy && (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }}>
                  <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0" opacity=".25"/><path d="M21 12a9 9 0 00-9-9"/>
                </svg>
              )}
              {aiStatus === 'done' && (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={aiStatus === 'done' ? '#14532D' : '#B71C1C'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                  <path d="M5 12l5 5 9-10"/>
                </svg>
              )}
              <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: aiStatus === 'error' ? '#B71C1C' : aiStatus === 'done' ? '#14532D' : '#D9F2EE' }}>
                {aiStatus === 'filling'    && tM('itemsListening')}
                {aiStatus === 'generating' && tM('itemsAiWorking')}
                {aiStatus === 'done'       && tM('itemsAiDone')}
                {aiStatus === 'error'      && (genError || tM('itemsAiError'))}
              </span>
              {aiStatus === 'error' && (
                <button type="button" onClick={handleGenerateDirect} style={{ height: 36, padding: '0 12px', border: 0, borderRadius: 18, background: '#fff', color: '#B71C1C', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                  {tM('itemsRetry')}
                </button>
              )}
            </div>
            {isBusy && (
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

          {/* ── HOLISTIC VIEW: flat list when pending items exist ── */}
          {suggestions.length > 0 && (
            <>
              {/* Accept all / Dismiss all banner */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 20, background: '#D9F2EE', border: `1px solid ${SURVEY_BG}22` }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={SURVEY_BG} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
                <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: SURVEY_INK }}>
                  {suggestions.length} hiányzó tétel
                </span>
                <button type="button" onClick={handleRejectAll} style={{ height: 30, padding: '0 11px', border: `1.5px solid ${SURVEY_BG}44`, borderRadius: 15, background: '#fff', color: '#5A5F68', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                  {tM('itemsRejectAllBtn')}
                </button>
                <button type="button" onClick={handleAcceptAll} style={{ height: 30, padding: '0 11px', border: 0, borderRadius: 15, background: SURVEY_BG, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                  {tM('itemsAcceptAllBtn')}
                </button>
              </div>

              {/* Interleaved list: confirmed cards + pending teal cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {holisticItems.map(item =>
                  item.is_confirmed ? (
                    <ItemRow key={item.id} item={item} onEdit={openEdit} />
                  ) : (
                    <PendingItemRow
                      key={item.id}
                      item={item}
                      onAccept={() => updateSurveyItem(surveyId, item.id, { is_confirmed: true })}
                      onDismiss={() => handleRejectOne(item)}
                    />
                  )
                )}
              </div>
            </>
          )}

          {/* ── GROUPED VIEW: pods by type when no pending items ── */}
          {suggestions.length === 0 && grouped.map(({ type, items: typeItems }) => {
            const m      = TYPE_META[type] || TYPE_META.other;
            const isOpen = !!openPods[type];
            const typeTotal = typeItems.reduce((s, i) => s + (i.suggested_price_huf || 0), 0);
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
                    {typeItems.length}×
                  </span>
                  {typeTotal > 0 && (
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.55)', flexShrink: 0 }}>
                      {tM('itemPriceHuf', { amount: Math.round(typeTotal).toLocaleString('hu-HU') })}
                    </span>
                  )}
                  <span style={{ flex: 1 }} />
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, transition: 'transform .2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </button>
                {isOpen && (
                  <div style={{ margin: '0 10px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {typeItems.map(item => (
                      <ItemRow key={item.id} item={item} onEdit={openEdit} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}

          {/* Empty state */}
          {allItems.length === 0 && aiStatus === 'idle' && (
            <div style={{ padding: '32px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9h4m-2-2v4"/></svg>
              <span style={{ fontSize: 18, fontWeight: 700, color: '#fff' }}>{tM('itemsEmptyTitle')}</span>
              <span style={{ fontSize: 14, fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>{tM('itemsEmptyHint')}</span>
            </div>
          )}

        </div>
      </div>

      {/* ── Bottom action bar ── */}
      {!anySheet && (
        <div style={{ position: 'fixed', zIndex: 20, left: 0, right: 0, bottom: 0, boxSizing: 'border-box', padding: `24px 16px calc(16px + env(safe-area-inset-bottom))`, background: `linear-gradient(to top, ${SURVEY_DEEP} 65%, rgba(0,0,0,0))`, display: 'flex', gap: 10 }}>
          <button
            type="button"
            onClick={() => { if (isReadOnly) { openUpgrade(); return; } setAudioTrigger(c => c + 1); }}
            aria-label={tM('itemsDictateBtn')}
            disabled={isBusy}
            style={{ flexShrink: 0, width: 60, height: 60, border: 0, borderRadius: 30, background: '#fff', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: isBusy ? 'default' : 'pointer', boxShadow: '0 10px 22px -10px rgba(14,17,22,0.4)', opacity: isBusy ? 0.5 : 1 }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6a3 3 0 106 0v6a3 3 0 10-6 0zM5 11a7 7 0 0014 0M12 18v3"/></svg>
          </button>
          <button
            type="button"
            onClick={handleGenerateDirect}
            disabled={isBusy}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: SURVEY_INK, color: '#fff', fontSize: 15, fontWeight: 700, cursor: isBusy ? 'not-allowed' : 'pointer', opacity: isBusy ? 0.5 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
            {tM('itemsAiBtn')}
          </button>
          <button
            type="button"
            onClick={openAdd}
            aria-label={tS('itemsAddBtn')}
            style={{ flexShrink: 0, width: 60, height: 60, border: 0, borderRadius: 30, background: SURVEY_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 10px 22px -10px rgba(10,127,114,0.6)' }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        </div>
      )}

      {/* ── Add / Edit sheet ── */}
      {addSheet && (
        <ItemSheet
          initial={addSheet.mode === 'edit' ? addSheet.item : null}
          entryId={entryId}
          surveyId={surveyId}
          onSave={handleSaveItem}
          onDelete={handleDeleteItem}
          onClose={closeSheet}
          tS={tS}
          tM={tM}
          tc={tc}
        />
      )}

      {/* ── Context menu sheet ── */}
      {contextMenu && (
        <Sheet onClose={closeSheet} ariaLabel={tM('itemsContextMenuTitle')}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 23, fontWeight: 700, color: '#0E1116' }}>
              {tM('itemsContextMenuTitle')}
            </span>
            <button type="button" onClick={closeSheet} aria-label={tc('close')} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </div>
          <button
            type="button"
            onClick={openTemplatePicker}
            style={{ display: 'flex', alignItems: 'center', gap: 14, height: 64, padding: '0 16px', border: 0, borderRadius: 20, background: '#fff', cursor: 'pointer', boxShadow: 'inset 0 1px 0 #fff, 0 10px 20px -10px rgba(0,0,0,0.5)', textAlign: 'left' }}
          >
            <span style={{ flexShrink: 0, width: 40, height: 40, borderRadius: 20, background: '#E8E5DF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#44413B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 9h6M9 12h6M9 15h4"/></svg>
            </span>
            <span style={{ flex: 1, fontSize: 16, fontWeight: 700, color: '#0E1116' }}>
              {tM('itemsApplyTemplate')}
            </span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}>
              <path d="M9 18l6-6-6-6"/>
            </svg>
          </button>
        </Sheet>
      )}

      {/* ── Template picker sheet ── */}
      {templatePicker && (
        <Sheet onClose={closeSheet} ariaLabel={tM('itemsTemplatePickerTitle')} maxHeight="96svh">
          <TemplatePickerSheet
            onApply={handleApplyTemplateEntries}
            onClose={closeSheet}
            tM={tM}
            tc={tc}
          />
        </Sheet>
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>

      {confirmDialog}
    </div>
  );
}

export default function ItemsMobile() {
  return <ReadOnlyUpgradeMobileProvider><ItemsMobileInner /></ReadOnlyUpgradeMobileProvider>;
}
