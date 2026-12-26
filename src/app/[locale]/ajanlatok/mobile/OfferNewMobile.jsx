'use client';

import { useState, useMemo, useCallback, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import useClientRights from '@/hooks/useClientRights';
import ClientOwnerOnly from '@/components/ClientOwnerOnly';
import { useApp } from '@/context/AppContext';
import { formatDate } from '@/lib/constants';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import useOnline from '@/hooks/useOnline';
import { AlertModal } from '@/components/Modal';
import UpgradeModal from '@/components/UpgradeModal';
import UpgradePrompt from '@/components/UpgradePrompt';
import AudioRecorder from '@/components/AudioRecorder';
import Sheet from '@/components/mobile/Sheet';
import QuickClientSheet from './QuickClientSheet';
import CardContext from '@/components/mobile/CardContext';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

const VIOLET = {
  bg: '#6D3FD1', fg: '#fff', deep: '#1C1038',
  tint: '#EDE7FB', glass: 'rgba(255,255,255,0.18)', soft: 'rgba(255,255,255,0.88)',
};

function AiDisclaimerCard({ text }) {
  return (
    <div style={{ background: '#FFF3E0', border: '1.5px solid #F59E0B', borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-start', width: '100%', boxSizing: 'border-box', maxWidth: 320 }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }}>
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
        <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
      <span style={{ fontSize: 13, fontWeight: 600, color: '#78350F', lineHeight: 1.5, textAlign: 'left' }}>{text}</span>
    </div>
  );
}

const STATUS_COLOR = {
  draft:    { bg: '#F1F1F3', fg: '#5A5F68' },
  sent:     { bg: '#DBEAFE', fg: '#1D4ED8' },
  accepted: { bg: '#DCFCE7', fg: '#16A34A' },
  rejected: { bg: '#FEE2E2', fg: '#B91C1C' },
};

// ─── Shared primitives ────────────────────────────────────────────────────────

function StepHeader({ stepStack, totalSteps, onBack, onClose }) {
  const current = stepStack.length;
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <button aria-label="Vissza" onClick={onBack}
        style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: VIOLET.glass, color: VIOLET.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
      </button>
      <span style={{ height: 36, padding: '0 14px', borderRadius: 18, fontSize: 13, fontWeight: 700, background: VIOLET.glass, display: 'inline-flex', alignItems: 'center' }}>
        {current} / {totalSteps}
      </span>
      <button aria-label="Bezárás" onClick={onClose}
        style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: VIOLET.glass, color: VIOLET.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
  );
}

function ChoiceCard({ icon, iconBg, title, desc, selected, onClick }) {
  return (
    <button onClick={onClick} aria-pressed={selected}
      style={{ width: '100%', minHeight: 100, boxSizing: 'border-box', padding: 16, border: 0, borderRadius: 26, background: '#fff', color: '#0E1116', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer',
        boxShadow: selected
          ? `0 0 0 3px ${VIOLET.bg}, 0 14px 26px -18px rgba(14,17,22,0.35)`
          : '0 1px 0 rgba(14,17,22,0.05), 0 14px 26px -18px rgba(14,17,22,0.35)' }}>
      <span style={{ flexShrink: 0, width: 52, height: 52, borderRadius: 26, background: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </span>
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, lineHeight: 1.1 }}>{title}</span>
        <span style={{ fontSize: 14, fontWeight: 600, color: '#4A4F57' }}>{desc}</span>
      </span>
      <span style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 14, border: `2px solid ${selected ? VIOLET.bg : '#C9C5BA'}`, background: selected ? VIOLET.bg : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {selected && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
      </span>
    </button>
  );
}

function SectionPicker({ label, items, selected, loading, onToggle, onAll, onNone, tAll, tNone }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>
          {label}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" onClick={onAll}
            style={{ height: 30, padding: '0 12px', border: 0, borderRadius: 15, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: 'rgba(255,255,255,0.14)', color: '#fff' }}>
            {tAll}
          </button>
          <button type="button" onClick={onNone}
            style={{ height: 30, padding: '0 12px', border: 0, borderRadius: 15, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: 'rgba(255,255,255,0.14)', color: '#fff' }}>
            {tNone}
          </button>
        </div>
      </div>
      {loading && (
        <div style={{ padding: '12px 0', display: 'flex', gap: 8, flexDirection: 'column' }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{ height: 48, borderRadius: 16, background: 'rgba(255,255,255,0.08)', animation: 'pulse 1.4s ease-in-out infinite' }} />
          ))}
        </div>
      )}
      {!loading && items.map(item => {
        const on = selected.has(item.id);
        return (
          <label key={item.id}
            style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 52, padding: '0 16px', borderRadius: 18, background: on ? '#fff' : 'rgba(255,255,255,0.08)', cursor: 'pointer', boxSizing: 'border-box' }}>
            <input type="checkbox" checked={on} onChange={() => onToggle(item.id)}
              style={{ width: 20, height: 20, accentColor: VIOLET.bg, flexShrink: 0 }} />
            <span style={{ fontSize: 15, fontWeight: 600, color: on ? '#0E1116' : 'rgba(255,255,255,0.85)', flex: 1 }}>
              {item.name}
            </span>
          </label>
        );
      })}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function OfferNewMobile() {
  const t  = useTranslations('quotes');
  const tM = useTranslations('mobilePods');
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOnline = useOnline();
  const {
    currentUser, surveys: allSurveys = [], clients = [],
    collectives: memberships = [], createQuote, createQuoteSection, createQuoteEntry,
    createClient, isDemoMode, quotes = [], cacheQuote,
  } = useApp();

  const navPrefix = isDemoMode ? '/demo' : '';
  const p = useCallback((path) => `${navPrefix}${path}`, [navPrefix]);

  // ── Navigation stack ──────────────────────────────────────────────────────
  const initialWs = searchParams.get('ws') || 'personal';
  // Opened from a project card's "+": workspace, name, client and survey are already decided
  const fromCard = searchParams.get('from') === 'card';
  const jobId = searchParams.get('job') || undefined;
  const cardSurvey = searchParams.get('survey');
  const preCheckId = searchParams.get('precheck') || undefined;
  const [stepStack, setStepStack] = useState(
    fromCard ? ['origin'] : searchParams.get('ws') ? ['workspace', 'origin'] : ['workspace']
  );
  const step = stepStack[stepStack.length - 1];
  const goTo = (s) => setStepStack(prev => [...prev, s]);
  const goBack = () => {
    if (stepStack.length <= 1) { if (fromCard) router.back(); else router.push(p('/ajanlatok')); return; }
    setStepStack(prev => prev.slice(0, -1));
  };
  const handleClose = () => router.push(p('/ajanlatok'));

  // ── Form state ────────────────────────────────────────────────────────────
  const [space,    setSpace]    = useState(initialWs);
  const canSetClient = useClientRights(space, setClientId);
  const [origin,   setOrigin]   = useState(cardSurvey ? 'survey' : null); // 'blank' | 'survey' | 'duplicate'
  const [surveyId, setSurveyId] = useState(cardSurvey);
  const [sourceQuoteId, setSourceQuoteId] = useState(null);
  const [title,    setTitle]    = useState(() => searchParams.get('title') || '');
  const [clientId, setClientId] = useState(() => searchParams.get('client'));

  // ── UI state ──────────────────────────────────────────────────────────────
  const [saving,       setSaving]       = useState(false);
  const [alertModal,   setAlertModal]   = useState({ open: false, message: '' });
  const [upgradeDocType, setUpgradeDocType] = useState(null);
  const [surveySearch, setSurveySearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [quoteSearch,  setQuoteSearch]  = useState('');
  const [quoteFilter,  setQuoteFilter]  = useState('all');
  const [newClientSheet, setNewClientSheet] = useState(false);

  // ── Section picker state ──────────────────────────────────────────────────
  const [surveyEntries,         setSurveyEntries]         = useState([]);
  const [selectedSurveyEntries, setSelectedSurveyEntries] = useState(new Set());
  const [sourceQuoteData,       setSourceQuoteData]       = useState(null);
  const [selectedSectionIds,    setSelectedSectionIds]    = useState(new Set());
  const [sectionsLoading,       setSectionsLoading]       = useState(false);

  // ── AI describe state ─────────────────────────────────────────────────────
  const [aiDescription, setAiDescription] = useState('');
  const [aiLabourOnly,  setAiLabourOnly]  = useState(false);
  const [dictTrigger,   setDictTrigger]   = useState(0);
  const [aiStepIndex,   setAiStepIndex]   = useState(0);

  const AI_STEPS = useMemo(() => [
    t('aiGeneratingStep1'),
    t('aiGeneratingStep2'),
    t('aiGeneratingStep3'),
    t('aiGeneratingStep4'),
  ], [t]);

  useEffect(() => {
    if (!saving || origin !== 'ai') return;
    setAiStepIndex(0);
    const id = setInterval(() => setAiStepIndex(i => (i + 1) % AI_STEPS.length), 2800);
    return () => clearInterval(id);
  }, [saving, origin, AI_STEPS.length]);

  // ── Subscription gate ─────────────────────────────────────────────────────

  // ── Collective gate — Basic users cannot create in a collective ───────────
  const { allowed: canCreateHere, upgradeTarget: collectiveUpgradeTarget } = useFeatureGate(
    'document_create',
    { inCollective: space !== 'personal' },
  );

  // ── Derived totals ────────────────────────────────────────────────────────
  // origin === 'blank': 3 steps; survey/duplicate/ai: 4 steps
  const totalSteps = origin === null || origin === 'blank' ? 3 : 4;

  // ── Space list ────────────────────────────────────────────────────────────
  const spaces = useMemo(() => {
    const list = [{
      id: 'personal', name: t('personalWorkspace'), desc: t('offerSpacePersonalDesc'),
      icon: 'M5 11h14v10H5zM8 11V8a4 4 0 018 0v3',
      ...PERSONAL_COLOR, type: 'personal',
    }];
    (memberships || []).forEach(m => {
      const col = podColor(m.collective_id);
      const isContributor = m.role === 'contributor';
      list.push({
        id: m.collective_id,
        name: m.name || t('collectiveFallback'),
        desc: isContributor ? t('offerSpaceContributorNote') : t('offerSpaceCollective'),
        icon: 'M9 8a3 3 0 106 0 3 3 0 10-6 0M3 20c0-3 2.7-5 6-5M21 20c0-3-2.7-5-6-5M7 20c0-2.2 2.2-4 5-4s5 1.8 5 4',
        ...col, type: isContributor ? 'contributor' : 'collective',
      });
    });
    return list;
  }, [memberships, t]);

  const selectedSpace = spaces.find(s => s.id === space) || spaces[0];

  // ── Survey groups ─────────────────────────────────────────────────────────
  const surveyGroups = useMemo(() => {
    const q   = surveySearch.trim().toLowerCase();
    const col = space !== 'personal' ? space : null;
    const byDate = (a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at);
    const all = (allSurveys || []).filter(s => !s.deleted_at && (!s.archived_at || showInactive)).sort(byDate);
    const personal   = all.filter(s => !s.collective_id);
    const collective = col ? all.filter(s => s.collective_id === col) : [];
    const filter = (arr) => !q ? arr : arr.filter(s => (s.title || '').toLowerCase().includes(q));
    const groups = [{ name: t('surveysPersonalGroup'), items: filter(personal) }];
    if (col) groups.push({ name: selectedSpace?.name || '', items: filter(collective) });
    return groups;
  }, [allSurveys, space, surveySearch, showInactive, t, selectedSpace]);

  const selectedSurvey = allSurveys.find(s => s.id === surveyId);

  // ── Quote list for picker ─────────────────────────────────────────────────
  const filteredQuotes = useMemo(() => {
    const q = quoteSearch.trim().toLowerCase();
    return (quotes || [])
      .filter(qt => !qt.deleted_at)
      .filter(qt => quoteFilter === 'all' || qt.status === quoteFilter)
      .filter(qt => !q || (qt.title || '').toLowerCase().includes(q))
      .sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at));
  }, [quotes, quoteSearch, quoteFilter]);

  const sourceQuote = (quotes || []).find(q => q.id === sourceQuoteId);

  // ── AI create handler ─────────────────────────────────────────────────────
  const handleAiCreate = useCallback(async () => {
    if (!title.trim()) { setAlertModal({ open: true, message: t('titleRequired') }); return; }
    setSaving(true);
    try {
      const res = await apiFetch('/api/quotes/ai-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description:   aiDescription.trim(),
          title:         title.trim(),
          client_id:     clientId || null,
          collective_id: space !== 'personal' ? space : null,
          tax_percent:   currentUser?.default_tax_percent ?? 27,
          labourOnly:    aiLabourOnly,
          job_id:        jobId,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (body.code === 'LIMIT_REACHED') { setUpgradeDocType(body.docType); return; }
        setAlertModal({ open: true, message: body.error || t('saveError') });
        return;
      }
      const { quoteId } = await res.json();
      // Inject into AppContext so the detail page finds it immediately
      const quoteRes = await apiFetch(`/api/quotes/${quoteId}`);
      if (quoteRes.ok) {
        const { quote } = await quoteRes.json();
        if (quote) cacheQuote(quote);
      }
      router.push(p(`/ajanlatok/${quoteId}`));
    } catch (err) {
      if (err?.code === 'LIMIT_REACHED') { setUpgradeDocType(err.docType); return; }
      setAlertModal({ open: true, message: err?.message || t('saveError') });
    } finally {
      setSaving(false);
    }
  }, [title, aiDescription, aiLabourOnly, clientId, jobId, space, currentUser, t, router, p, cacheQuote]);

  // ── Create handler ────────────────────────────────────────────────────────
  const handleCreate = async (picked) => {
    const from = typeof picked === 'string' ? picked : origin;
    if (from === 'ai') { handleAiCreate(); return; }
    if (!title.trim()) { setAlertModal({ open: true, message: t('titleRequired') }); return; }
    setSaving(true);
    try {
      const newQuote = await createQuote({
        title:        title.trim(),
        clientId:     clientId || null,
        collectiveId: space !== 'personal' ? space : null,
        taxPercent:   currentUser?.default_tax_percent ?? 27,
        surveyId:     from === 'survey' ? surveyId : null,
        jobId,
        preCheckId,
      });
      const newId = newQuote.id;

      if (from === 'survey' && surveyId && newId) {
        const entryIds = surveyEntries.length > 0 && selectedSurveyEntries.size < surveyEntries.length
          ? [...selectedSurveyEntries]
          : undefined;
        await apiFetch(`/api/quotes/${newId}/import-survey`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(entryIds ? { entry_ids: entryIds } : {}),
        }).catch(() => {});
      }

      if (from === 'duplicate' && sourceQuoteId && newId && selectedSectionIds.size > 0) {
        const srcData     = sourceQuoteData || (await apiFetch(`/api/quotes/${sourceQuoteId}`).then(r => r.ok ? r.json() : null));
        const srcSections = srcData?.sections || [];
        const srcEntries  = srcData?.entries  || [];
        const sectionsToImport = sourceQuoteData && selectedSectionIds.size < srcSections.length
          ? srcSections.filter(s => selectedSectionIds.has(s.id))
          : srcSections;
        for (const section of sectionsToImport) {
          const newSection = await createQuoteSection(newId, {
            name:         section.name,
            description:  section.description  || null,
            width_m:      section.width_m       ?? null,
            length_m:     section.length_m      ?? null,
            height_m:     section.height_m      ?? null,
            window_count: section.window_count  || 0,
            door_count:   section.door_count    || 0,
            sort_order:   section.sort_order    ?? 0,
          });
          for (const e of srcEntries.filter(e => e.section_id === section.id)) {
            await createQuoteEntry({
              quoteId: newId, userId: currentUser.id,
              workDescription: e.work_description, amountHuf: e.amount_huf,
              notes: e.notes || '', entryType: e.entry_type,
              quantity: e.quantity, unit: e.unit, unitPrice: e.unit_price,
              sectionId: newSection.id,
            });
          }
        }
        for (const e of srcEntries.filter(e => !e.section_id)) {
          await createQuoteEntry({
            quoteId: newId, userId: currentUser.id,
            workDescription: e.work_description, amountHuf: e.amount_huf,
            notes: e.notes || '', entryType: e.entry_type,
            quantity: e.quantity, unit: e.unit, unitPrice: e.unit_price,
            sectionId: null,
          });
        }
      }

      router.push(p(`/ajanlatok/${newId}`));
    } catch (err) {
      if (err?.code === 'LIMIT_REACHED') { setUpgradeDocType(err.docType); return; }
      setAlertModal({ open: true, message: err?.message || t('saveError') });
    } finally {
      setSaving(false);
    }
  };

  // ── Shared outer container ────────────────────────────────────────────────
  const outerStyle = {
    height: '100%', overflow: 'hidden', background: VIOLET.deep, color: '#fff',
    fontFamily: 'var(--font-main, "Plus Jakarta Sans", system-ui, sans-serif)',
  };

  const headerStyle = {
    position: 'relative', overflow: 'hidden', boxSizing: 'border-box',
    padding: 'max(18px, env(safe-area-inset-top)) 16px 20px', borderRadius: '0 0 32px 32px',
    background: VIOLET.bg, color: VIOLET.fg,
    display: 'flex', flexDirection: 'column', gap: 12,
  };

  const bottomBar = (primaryLabel, primaryDisabled, onPrimary, showBack = true, spinner = false) => (
    <div style={{ position: 'fixed', zIndex: 20, left: 0, right: 0, bottom: 0, boxSizing: 'border-box',
      padding: `28px 16px calc(18px + env(safe-area-inset-bottom))`,
      background: `linear-gradient(to top, ${VIOLET.deep} 65%, rgba(0,0,0,0))`,
      display: 'flex', gap: 10 }}>
      {showBack && (
        <button aria-label={t('back')} onClick={goBack}
          style={{ flexShrink: 0, width: 60, height: 60, border: 0, borderRadius: 30, background: '#fff', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 10px 22px -10px rgba(14,17,22,0.4)' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
        </button>
      )}
      <button onClick={onPrimary} disabled={primaryDisabled}
        style={{ flex: 1, height: 60, border: 0, borderRadius: 30, fontSize: 17, fontWeight: 700, cursor: primaryDisabled ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          background: primaryDisabled ? '#B9B5AA' : VIOLET.bg,
          color: '#fff',
          boxShadow: primaryDisabled ? 'none' : '0 14px 26px -12px rgba(14,17,22,0.6)' }}>
        {spinner && (
          <svg className="animate-spin" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M12 2a10 10 0 0 1 10 10"/>
          </svg>
        )}
        {primaryLabel}
        {!spinner && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
      </button>
    </div>
  );

  // ── STEP: workspace ───────────────────────────────────────────────────────
  if (step === 'workspace') {
    return (
      <div className="m-root" style={outerStyle}>
        {!isOnline && <div style={{ position: 'sticky', top: 0, zIndex: 30, background: '#B71C1C', color: '#fff', padding: '10px 16px', fontSize: 14, fontWeight: 700, textAlign: 'center' }}>{t('offlineBanner')}</div>}
        <div style={{ overflowY: 'auto', paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)', background: VIOLET.deep, height: '100%' }}>
          <header style={headerStyle}>
            <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.08)' }} />
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button aria-label={t('close')} onClick={handleClose}
                style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: VIOLET.glass, color: VIOLET.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
              <span style={{ height: 36, padding: '0 14px', borderRadius: 18, fontSize: 13, fontWeight: 700, background: VIOLET.glass, display: 'inline-flex', alignItems: 'center' }}>
                1 / {totalSteps}
              </span>
              <span style={{ width: 48 }} />
            </div>
            <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: VIOLET.soft }}>{t('new')}</span>
            <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              {t('offerStep1Heading')}
            </h1>
          </header>

          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {spaces.map(sp => (
              <ChoiceCard
                key={sp.id}
                icon={<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={sp.fg} strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={sp.icon}/></svg>}
                iconBg={sp.bg}
                title={sp.name}
                desc={sp.desc}
                selected={space === sp.id}
                onClick={() => setSpace(sp.id)}
              />
            ))}
            {space !== 'personal' && (
              <div style={{ boxSizing: 'border-box', padding: '14px 16px', borderRadius: 22, background: '#FFF3E3', color: '#6B3300', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }}><path d="M12 8v5M12 16h.01M12 3a9 9 0 100 18 9 9 0 000-18z"/></svg>
                <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>
                  <b>{selectedSpace?.type === 'contributor' ? t('offerContributorNoteTitle') : t('offerCollectiveNoteTitle')}</b><br/>
                  {selectedSpace?.type === 'contributor' ? t('offerContributorNoteText') : t('offerCollectiveNoteText')}
                </span>
              </div>
            )}
            {!canCreateHere && (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <UpgradePrompt target={collectiveUpgradeTarget || 'premium'} variant="inline" />
              </div>
            )}
          </div>
        </div>
        {bottomBar(t('offerStep1Btn'), !canCreateHere, () => goTo('origin'), false)}
      </div>
    );
  }

  // ── STEP: origin ──────────────────────────────────────────────────────────
  if (step === 'origin') {
    const ORIGIN_OPTIONS = [
      {
        key: 'blank',
        iconBg: '#15181E',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 8v8M8 12h8"/></svg>,
        title: t('originBlankTitle'),
        desc:  t('originBlankDesc'),
        info:  t('originBlankInfo'),
      },
      {
        key: 'survey',
        iconBg: '#0A7F72',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/></svg>,
        title: t('originSurveyTitle'),
        desc:  t('originSurveyDesc'),
        info:  t('originSurveyInfo'),
      },
      {
        key: 'duplicate',
        iconBg: '#C4860A',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>,
        title: t('originDuplicateTitle'),
        desc:  t('originDuplicateDesc'),
        info:  t('originDuplicateInfo'),
      },
      {
        key: 'ai',
        iconBg: '#1E3A5F',
        icon: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2l1.6 4.8H18l-3.6 2.8 1.4 4.4L12 11.6 8.2 14l1.4-4.4L6 6.8h4.4z"/><circle cx="12" cy="20" r="1.5" fill="#fff" stroke="none"/></svg>,
        title: t('originAiTitle'),
        desc:  t('originAiDesc'),
        info:  t('originAiInfo'),
      },
    ];

    const selectedOrigin = origin || 'blank';

    const handleOriginNext = () => {
      if (selectedOrigin === 'ai')        goTo('details');
      if (selectedOrigin === 'blank')     goTo('details');
      if (selectedOrigin === 'survey')    goTo(fromCard && surveyId ? 'details' : 'survey-pick');
      if (selectedOrigin === 'duplicate') goTo('quote-pick');
      // Nothing left to fill in: create right away (errors show on the details step)
      if (fromCard && (selectedOrigin === 'blank' || (selectedOrigin === 'survey' && surveyId))) handleCreate(selectedOrigin);
    };

    return (
      <div className="m-root" style={outerStyle}>
        <div style={{ overflowY: 'auto', paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)', background: VIOLET.deep, height: '100%' }}>
          <header style={headerStyle}>
            <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.08)' }} />
            <StepHeader stepStack={stepStack} totalSteps={totalSteps} onBack={goBack} onClose={handleClose} />
            <CardContext />
            <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: VIOLET.soft }}>{t('new')}</span>
            <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              {t('originTitle')}
            </h1>
          </header>

          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {ORIGIN_OPTIONS.map(opt => {
              const isSelected = selectedOrigin === opt.key;
              return (
                <div key={opt.key} style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  <div style={{ position: 'relative' }}>
                    <ChoiceCard
                      icon={opt.icon}
                      iconBg={opt.iconBg}
                      title={opt.title}
                      desc={opt.desc}
                      selected={isSelected}
                      onClick={() => setOrigin(opt.key)}
                    />
                    {opt.comingSoon && (
                      <span style={{ position: 'absolute', top: 12, right: 48, height: 22, padding: '0 10px', borderRadius: 11, background: '#1E3A5F', color: '#90B4E8', fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', display: 'inline-flex', alignItems: 'center', pointerEvents: 'none' }}>
                        Hamarosan
                      </span>
                    )}
                  </div>
                  {isSelected && (
                    <div style={{ marginTop: 8, padding: '14px 16px', borderRadius: 18, background: 'rgba(255,255,255,0.1)', borderLeft: `3px solid ${opt.iconBg}` }}>
                      <p style={{ margin: 0, fontSize: 14, fontWeight: 500, color: 'rgba(255,255,255,0.85)', lineHeight: 1.55 }}>
                        {opt.info}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        {bottomBar(t('offerStep1Btn'), false, handleOriginNext)}
      </div>
    );
  }

  // ── STEP: ai-describe ────────────────────────────────────────────────────
  if (step === 'ai-describe') {
    return (
      <div className="m-root" style={outerStyle}>
        <div style={{ overflowY: 'auto', paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)', background: VIOLET.deep, height: '100%' }}>
          <header style={headerStyle}>
            <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.08)' }} />
            <StepHeader stepStack={stepStack} totalSteps={totalSteps} onBack={goBack} onClose={handleClose} />
            <CardContext />
            <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: VIOLET.soft }}>{t('aiDescribeKicker')}</span>
            <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              {t('aiDescribeHeading')}
            </h1>
          </header>

          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.65)', lineHeight: 1.5 }}>
              {t('aiDescribeGuide')}
            </p>

            <div style={{ position: 'relative' }}>
              <textarea maxLength={LIMIT.prompt}
                value={aiDescription}
                onChange={e => setAiDescription(e.target.value)}
                placeholder={t('aiDescribePlaceholder')}
                style={{
                  width: '100%', boxSizing: 'border-box',
                  padding: '16px 60px 16px 16px',
                  borderRadius: 20, border: 0,
                  background: '#fff', color: '#0E1116',
                  fontSize: 16, fontWeight: 500, lineHeight: 1.6,
                  resize: 'none', outline: 'none', fontFamily: 'inherit',
                  minHeight: 'calc(var(--100vh, 100dvh) - 420px)',
                  overflowY: 'auto', display: 'block',
                  boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 10px 20px -16px rgba(14,17,22,0.4)',
                  WebkitAppearance: 'none', appearance: 'none',
                }}
                aria-label={t('aiDescribeHeading')}
              />
              <button
                type="button"
                onClick={() => setDictTrigger(n => n + 1)}
                aria-label={t('aiDescribeDictateBtn')}
                style={{ position: 'absolute', right: 10, bottom: 10, width: 44, height: 44, border: 0, borderRadius: 22, background: VIOLET.bg, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
              </button>
            </div>

            {/* Labour / Material toggle */}
            <button
              type="button"
              onClick={() => setAiLabourOnly(v => !v)}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left' }}
            >
              <span style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>
                {aiLabourOnly ? tM('labourOnlyLabel') : tM('labourAndMaterialLabel')}
              </span>
              <div style={{ width: 48, height: 28, borderRadius: 14, background: aiLabourOnly ? '#fff' : 'rgba(255,255,255,0.25)', flexShrink: 0, position: 'relative', transition: 'background 0.2s' }}>
                <div style={{ position: 'absolute', top: 4, left: aiLabourOnly ? 24 : 4, width: 20, height: 20, borderRadius: 10, background: aiLabourOnly ? VIOLET.bg : '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' }} />
              </div>
            </button>

            <AudioRecorder
              hideTriggerButton
              externalTrigger={dictTrigger}
              onTranscript={text => setAiDescription(prev => prev ? `${prev}\n${text}` : text)}
              onError={msg => setAlertModal({ open: true, message: msg })}
              hasContent={aiDescription.length > 0}
            />
          </div>
        </div>

        {!saving && bottomBar(
          t('createQuoteAi'),
          !aiDescription.trim(),
          handleAiCreate,
          true,
          false,
        )}

        {/* AI generating overlay */}
        {saving && (
          <Sheet ariaLabel={t('aiGeneratingStep1')} height="88svh" zIndex={300}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, padding: '0 24px' }}>
              <div style={{ position: 'relative', width: 100, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: `${VIOLET.bg}22`, animation: 'ai-ring 1.6s ease-in-out infinite' }} />
                <div style={{ width: 72, height: 72, borderRadius: '50%', background: VIOLET.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 26, fontWeight: 700, color: '#0E1116', lineHeight: 1.1 }}>
                  {AI_STEPS[aiStepIndex]}
                </span>
                <AiDisclaimerCard text={tM('aiDisclaimer')} />
              </div>
            </div>
            <style>{`@keyframes ai-ring { 0%,100%{transform:scale(1);opacity:.6} 50%{transform:scale(1.35);opacity:.15} }`}</style>
          </Sheet>
        )}
      </div>
    );
  }

  // ── STEP: survey-pick ─────────────────────────────────────────────────────
  if (step === 'survey-pick') {
    const hasSurveys = surveyGroups.some(g => g.items.length > 0);

    return (
      <div className="m-root" style={outerStyle}>
        <div style={{ overflowY: 'auto', paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)', background: VIOLET.deep, height: '100%' }}>
          <header style={headerStyle}>
            <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.08)' }} />
            <StepHeader stepStack={stepStack} totalSteps={totalSteps} onBack={goBack} onClose={handleClose} />
            <CardContext />
            <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: VIOLET.soft }}>{t('new')}</span>
            <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              {t('survey')}
            </h1>
          </header>

          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input maxLength={LIMIT.search}
              type="search"
              placeholder={t('surveysSearchPlaceholder')}
              value={surveySearch}
              onChange={e => setSurveySearch(e.target.value)}
              aria-label={t('surveysSearchPlaceholder')}
              style={{ width: '100%', boxSizing: 'border-box', height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 10px 20px -16px rgba(14,17,22,0.4)' }}
            />

            {!hasSurveys && (
              <p style={{ textAlign: 'center', fontSize: 15, fontWeight: 600, color: 'rgba(255,255,255,0.6)', margin: '24px 0' }}>
                {surveySearch ? t('surveysNoResult') : t('surveysEmpty')}
              </p>
            )}

            {surveyGroups.map(g => g.items.length > 0 && (
              <div key={g.name} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>{g.name}</span>
                {g.items.map(sv => (
                  <button key={sv.id} onClick={() => {
                    setSurveyId(sv.id);
                    if (sv.location  && !title.trim())  setTitle(sv.title || '');
                    if (sv.client_id && !clientId)      setClientId(sv.client_id);
                    if (sv.title     && !title.trim())  setTitle(sv.title);
                    setSurveyEntries([]);
                    setSelectedSurveyEntries(new Set());
                    setSectionsLoading(true);
                    apiFetch(`/api/surveys/${sv.id}`)
                      .then(r => r.json())
                      .then(d => {
                        const entries = (d.entries || []).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
                        setSurveyEntries(entries);
                        setSelectedSurveyEntries(new Set(entries.map(e => e.id)));
                      })
                      .catch(() => {})
                      .finally(() => setSectionsLoading(false));
                    goTo('details');
                  }}
                    style={{ width: '100%', minHeight: 72, boxSizing: 'border-box', padding: '12px 16px', border: 0, borderRadius: 22, background: '#fff', color: '#0E1116', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', opacity: sv.archived_at ? 0.7 : 1,
                      boxShadow: surveyId === sv.id ? `0 0 0 3px ${VIOLET.bg}` : '0 1px 0 rgba(14,17,22,0.05), 0 12px 22px -18px rgba(14,17,22,0.35)' }}>
                    <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 16, fontWeight: 700, color: '#0E1116' }}>{sv.title}</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#5A5F68' }}>
                        {[sv.location, sv.created_at ? formatDate(sv.created_at) : null].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {sv.archived_at && <span style={{ height: 24, padding: '0 10px', borderRadius: 12, fontSize: 11, fontWeight: 700, background: '#F0F0F2', color: '#5A5F68' }}>{t('surveyInactive')}</span>}
                  </button>
                ))}
              </div>
            ))}

            <button onClick={() => setShowInactive(v => !v)}
              style={{ minHeight: 48, border: 0, borderRadius: 24, background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
              {showInactive ? t('surveysHideInactive') : t('surveysShowInactive')}
            </button>
          </div>
        </div>
        {bottomBar(t('offerStep1Btn'), !surveyId, () => goTo('details'))}
      </div>
    );
  }

  // ── STEP: quote-pick ──────────────────────────────────────────────────────
  if (step === 'quote-pick') {
    return (
      <div className="m-root" style={outerStyle}>
        <div style={{ overflowY: 'auto', paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)', background: VIOLET.deep, height: '100%' }}>
          <header style={headerStyle}>
            <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.08)' }} />
            <StepHeader stepStack={stepStack} totalSteps={totalSteps} onBack={goBack} onClose={handleClose} />
            <CardContext />
            <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: VIOLET.soft }}>{t('new')}</span>
            <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              {t('quotePickTitle')}
            </h1>
          </header>

          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input maxLength={LIMIT.search}
              type="search"
              placeholder={t('quotePickSearch')}
              value={quoteSearch}
              onChange={e => setQuoteSearch(e.target.value)}
              aria-label={t('quotePickSearch')}
              style={{ width: '100%', boxSizing: 'border-box', height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 10px 20px -16px rgba(14,17,22,0.4)' }}
            />

            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2, scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}>
              {[
                { key: 'all',      label: t('filterAll') },
                { key: 'draft',    label: t('statusDraft'),    ...STATUS_COLOR.draft },
                { key: 'sent',     label: t('statusSent'),     ...STATUS_COLOR.sent },
                { key: 'accepted', label: t('statusAccepted'), ...STATUS_COLOR.accepted },
                { key: 'rejected', label: t('statusRejected'), ...STATUS_COLOR.rejected },
              ].map(f => {
                const on = quoteFilter === f.key;
                return (
                  <button key={f.key} onClick={() => setQuoteFilter(f.key)}
                    style={{ flexShrink: 0, height: 40, padding: '0 16px', border: 0, borderRadius: 20, fontSize: 14, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
                      background: on ? '#fff' : 'rgba(255,255,255,0.14)',
                      color: on ? (f.fg || '#0E1116') : 'rgba(255,255,255,0.8)' }}>
                    {f.label}
                  </button>
                );
              })}
            </div>

            {filteredQuotes.length === 0 && (
              <p style={{ textAlign: 'center', fontSize: 15, fontWeight: 600, color: 'rgba(255,255,255,0.6)', margin: '24px 0' }}>
                {t('quotePickEmpty')}
              </p>
            )}

            {filteredQuotes.map(qt => {
              const client = clients.find(c => c.id === qt.client_id);
              const sc = STATUS_COLOR[qt.status] || STATUS_COLOR.draft;
              return (
                <button key={qt.id} onClick={() => {
                  setSourceQuoteId(qt.id);
                  setTitle(`${qt.title} ${t('duplicateSuffix')}`);
                  setClientId(qt.client_id || null);
                  setSourceQuoteData(null);
                  setSelectedSectionIds(new Set());
                  setSectionsLoading(true);
                  apiFetch(`/api/quotes/${qt.id}`)
                    .then(r => r.json())
                    .then(d => {
                      setSourceQuoteData(d);
                      setSelectedSectionIds(new Set((d.sections || []).map(s => s.id)));
                    })
                    .catch(() => {})
                    .finally(() => setSectionsLoading(false));
                  goTo('details');
                }}
                  style={{ width: '100%', minHeight: 72, boxSizing: 'border-box', padding: '12px 16px', border: 0, borderRadius: 22, background: '#fff', color: '#0E1116', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer',
                    boxShadow: sourceQuoteId === qt.id ? `0 0 0 3px ${VIOLET.bg}` : '0 1px 0 rgba(14,17,22,0.05), 0 12px 22px -18px rgba(14,17,22,0.35)' }}>
                  <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 16, fontWeight: 700, color: '#0E1116' }}>{qt.title}</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#5A5F68' }}>
                      {[client?.name, qt.created_at ? formatDate(qt.created_at) : null].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span style={{ flexShrink: 0, height: 24, padding: '0 10px', borderRadius: 12, fontSize: 11, fontWeight: 700, background: sc.bg, color: sc.fg, display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                    {t(`status${qt.status?.charAt(0).toUpperCase()}${qt.status?.slice(1)}` ) || qt.status}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        {bottomBar(t('offerStep1Btn'), !sourceQuoteId, () => goTo('details'))}
      </div>
    );
  }

  // ── STEP: details ─────────────────────────────────────────────────────────
  if (step === 'details') {
    const selectedClient = clients.find(c => c.id === clientId);

    return (
      <div className="m-root" style={outerStyle}>
        <div style={{ overflowY: 'auto', paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)', background: VIOLET.deep, height: '100%' }}>
          <header style={headerStyle}>
            <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.08)' }} />
            <StepHeader stepStack={stepStack} totalSteps={totalSteps} onBack={goBack} onClose={handleClose} />
            <CardContext />
            <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: VIOLET.soft }}>{t('new')}</span>
            <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              {t('basicData')}
            </h1>
          </header>

          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>

            {/* Title: a card's offer takes the project's name */}
            {!(fromCard && searchParams.get('title')) && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>{t('metaTitle')}</span>
              <input maxLength={LIMIT.name}
                type="text"
                autoFocus
                placeholder={t('metaTitlePlaceholder')}
                value={title}
                onChange={e => setTitle(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: '#0E1116' }}
              />
            </label>
            )}

            {/* Client */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>{t('client')}</span>
              {canSetClient ? (
              <div style={{ display: 'flex', gap: 10 }}>
                <select
                  value={clientId || ''}
                  onChange={e => setClientId(e.target.value || null)}
                  style={{ flex: 1, height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 16, fontWeight: 500, color: '#0E1116', cursor: 'pointer' }}
                  aria-label={t('client')}
                >
                  <option value="">{t('client')}…</option>
                  {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <button aria-label={t('newClientTitle')} onClick={() => setNewClientSheet(true)}
                  style={{ flexShrink: 0, width: 56, height: 56, border: 0, borderRadius: 28, background: '#fff', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                </button>
              </div>
              ) : <ClientOwnerOnly />}
            </div>

            {/* Section picker — survey */}
            {origin === 'survey' && (surveyEntries.length > 0 || sectionsLoading) && (
              <SectionPicker
                label={t('offerSectionsTitle')}
                items={surveyEntries.map(e => ({ id: e.id, name: e.name }))}
                selected={selectedSurveyEntries}
                loading={sectionsLoading}
                onToggle={id => setSelectedSurveyEntries(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; })}
                onAll={() => setSelectedSurveyEntries(new Set(surveyEntries.map(e => e.id)))}
                onNone={() => setSelectedSurveyEntries(new Set())}
                tAll={t('filterAll')}
                tNone={t('sectionPickNone')}
              />
            )}

            {/* Unified duplicate block */}
            {origin === 'duplicate' && sourceQuote && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '16px', borderRadius: 22, background: 'rgba(255,255,255,0.1)' }}>
                <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: VIOLET.soft }}>
                  {t('duplicateWhat')}
                </span>

                {/* Section picker — original SectionPicker, proven working */}
                <SectionPicker
                  label={t('duplicateWithSections')}
                  items={(sourceQuoteData?.sections || []).map(s => ({ id: s.id, name: s.name }))}
                  selected={selectedSectionIds}
                  loading={sectionsLoading}
                  onToggle={id => setSelectedSectionIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; })}
                  onAll={() => setSelectedSectionIds(new Set((sourceQuoteData?.sections || []).map(s => s.id)))}
                  onNone={() => setSelectedSectionIds(new Set())}
                  tAll={t('filterAll')}
                  tNone={t('sectionPickNone')}
                />

              </div>
            )}

            {/* Survey pre-fill indicator */}
            {origin === 'survey' && selectedSurvey && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 20, background: 'rgba(255,255,255,0.1)' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/></svg>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.8)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedSurvey.title}</span>
                <button onClick={() => { setSurveyId(null); setStepStack(prev => [...prev.slice(0, -1), 'survey-pick']); }}
                  style={{ width: 32, height: 32, border: 0, borderRadius: 16, background: 'rgba(255,255,255,0.15)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
              </div>
            )}
          </div>
        </div>

        {!canCreateHere && (
          <div style={{ position: 'fixed', zIndex: 21, left: 0, right: 0, bottom: 'calc(100px + env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
            <div style={{ pointerEvents: 'auto' }}>
              <UpgradePrompt target={collectiveUpgradeTarget || 'premium'} variant="inline" />
            </div>
          </div>
        )}
        {bottomBar(
          saving ? '…' : (origin === 'ai' ? t('offerStep1Btn') : t('createQuote')),
          saving || !title.trim() || !canCreateHere,
          origin === 'ai' ? () => goTo('ai-describe') : handleCreate,
          true,
          false,
        )}

        <AlertModal isOpen={alertModal.open} onClose={() => setAlertModal({ open: false, message: '' })} message={alertModal.message} type="error" />
        <UpgradeModal isOpen={!!upgradeDocType} onClose={() => setUpgradeDocType(null)} docType={upgradeDocType} />
        {newClientSheet && (
          <QuickClientSheet
            createClient={createClient}
            onCreated={(client) => { setClientId(client.id); setNewClientSheet(false); }}
            onClose={() => setNewClientSheet(false)}
          />
        )}
      </div>
    );
  }

  return null;
}
