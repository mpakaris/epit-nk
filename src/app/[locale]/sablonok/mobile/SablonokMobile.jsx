'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { getEffectiveTier } from '@/lib/featureGates';
import UpgradeModal from '@/components/UpgradeModal';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { TemplateDetailSheet } from './TemplateDetailSheet';
import { TemplateTile, SuggestionCard } from './TemplateCards';
import { TemplateFormSheet } from './TemplateFormSheet';
import { AiGeneratorSection } from './AiGeneratorSection';
import { TRADE_ORDER, TRADE_COLOR, HEADER_BG } from './sablonShared';

// ─── Constants ───────────────────────────────────────────────────────────────

// ─── TemplateDetailSheet ─────────────────────────────────────────────────────

// ─── TemplateTile ─────────────────────────────────────────────────────────────

// ─── SuggestionCard — full-width card for AI-generated suggestions in POD 2 ──

// ─── TileGrid ─────────────────────────────────────────────────────────────────

function TileGrid({ templates, onSelect, t, showTrade = false }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
      {templates.map(tmpl => (
        <TemplateTile key={tmpl.id} template={tmpl} onSelect={onSelect} t={t} showTrade={showTrade} />
      ))}
    </div>
  );
}

// ─── EntrySheet ───────────────────────────────────────────────────────────────

// ─── Stepper UI helpers (defined outside to satisfy react-hooks rules) ────────

// ─── TemplateFormSheet — multi-step stepper ───────────────────────────────────

// ─── QuoteGallerySheet ───────────────────────────────────────────────────────

// ─── GenerateProgressSheet ───────────────────────────────────────────────────

// ─── AiGeneratorSection ──────────────────────────────────────────────────────

// ─── Main page ───────────────────────────────────────────────────────────────

export default function SablonokMobile() {
  const t      = useTranslations('sablonok');
  const router = useRouter();
  const { currentUser, isDemoMode } = useApp();
  const tier = getEffectiveTier(currentUser ?? {});
  const canCreateOwn  = tier !== 'free'; // Basic+ can create own templates
  const canUseAI      = tier !== 'free'; // Basic+ can use AI generator
  const canDuplicate  = tier !== 'free'; // Basic+ can duplicate platform templates

  const [aiGenerated, setAiGenerated] = useState(false);
  const [platform, setPlatform]   = useState([]);
  const [userTmpls, setUserTmpls] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [tab, setTab]             = useState('platform');
  const [selected, setSelected]   = useState(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [query, setQuery]         = useState('');
  const [openTrade, setOpenTrade] = useState(null);
  const [compactBar, setCompactBar] = useState(false);
  const [formOpen,       setFormOpen]       = useState(false);
  const [formMode,       setFormMode]       = useState('create');
  const [formTemplate,   setFormTemplate]   = useState(null);
  const [openPod, setOpenPod] = useState(1); // 1 | 2 | 3 | null
  const togglePod = (n) => setOpenPod(prev => prev === n ? null : n);

  // Split user templates: suggestions (ai_generated, pending review) vs finalized
  const finalTmpls  = userTmpls.filter(tmpl => tmpl.source !== 'ai_generated');
  const suggestions = userTmpls.filter(tmpl => tmpl.source === 'ai_generated');

  // Open POD 2 when suggestions exist
  useEffect(() => {
    if (suggestions.length > 0) {
      const timer = setTimeout(() => setOpenPod(2), 0);
      return () => clearTimeout(timer);
    }
  }, [suggestions.length]);

  const [addTmplUpgradeOpen, setAddTmplUpgradeOpen] = useState(false);
  function openCreate()          { setFormTemplate(null); setFormMode('create');  setFormOpen(true); }
  function openAddTemplate()     { if (!canCreateOwn) { setAddTmplUpgradeOpen(true); return; } openCreate(); }
  // "New template" in the dashboard's + sheet lands here; wait for the user so the tier is known
  const wantsNew = useSearchParams().get('new') === '1';
  const userId = currentUser?.id;
  useEffect(() => {
    if (!wantsNew || !userId) return;
    const timer = setTimeout(openAddTemplate, 0);
    return () => clearTimeout(timer);
  }, [wantsNew, userId]); // eslint-disable-line react-hooks/exhaustive-deps
  function openEdit(tmpl)     { setFormTemplate(tmpl); setFormMode('edit');    setFormOpen(true); }
  function openApprove(tmpl)  { setFormTemplate(tmpl); setFormMode('approve'); setFormOpen(true); }
  function handleUserSelect(tmpl) {
    tmpl.source === 'ai_generated' ? openApprove(tmpl) : openEdit(tmpl);
  }

  async function handleSaveTemplate({ name, trade, section_names, entries }, id, approve = false) {
    if (id) {
      const body = { name, trade, section_names, entries };
      if (approve) body.source = 'manual';
      const res = await apiFetch(`/api/sablonok/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        if (d.limit_reached) { setUpgradeOpen(true); return; }
        throw new Error(d.error);
      }
      await fetchTemplates();
    } else {
      const res = await apiFetch('/api/sablonok', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, trade, section_names, entries }) });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        if (d.limit_reached) { setUpgradeOpen(true); return; }
        throw new Error(d.error);
      }
      await fetchTemplates();
    }
  }

  async function handleDeleteTemplate(id) {
    const res = await apiFetch(`/api/sablonok/${id}`, { method: 'DELETE' });
    if (!res.ok) { const d = await res.json(); throw new Error(d.error); }
    await fetchTemplates();
  }

  async function handleDuplicate(template) {
    if (!canDuplicate) { setUpgradeOpen(true); return; }
    const entries = (template.template_entries || []).map(e => ({
      name: e.name,
      entry_type: e.entry_type,
      unit: e.unit,
      qty_formula: e.qty_formula || 'fixed',
      qty_rate: e.qty_rate ?? 1,
      suggested_price_huf: e.suggested_price_huf ?? null,
      section: e.section || 'fo_munka',
    }));
    const res = await apiFetch('/api/sablonok', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `${template.name}_copy`,
        trade: template.trade_key || template.trade || 'általános',
        entries,
        source: 'duplicated',
      }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      if (d.limit_reached || d.upgrade_required) { setUpgradeOpen(true); return; }
      throw new Error(d.error || 'Hiba történt');
    }
    await fetchTemplates();
    setTab('user');
    setSelected(null);
    setFormOpen(false);
  }

  const scrollRef = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => setCompactBar(el.scrollTop > 100);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await apiFetch('/api/sablonok');
      const data = await res.json();
      if (res.ok) {
        setPlatform(data.platform || []);
        setUserTmpls(data.user || []);
        setAiGenerated(!!data.ai_templates_generated);
      }
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { fetchTemplates(); }, [fetchTemplates]);

  // Group by trade_key for ordered sections
  const groups     = {};
  const tradeLabel = {};
  for (const tmpl of platform) {
    const key = tmpl.trade_key || tmpl.trade;
    if (!groups[key]) groups[key] = [];
    groups[key].push(tmpl);
    tradeLabel[key] = tmpl.trade;
  }
  const orderedTrades = [
    ...TRADE_ORDER.filter(k => groups[k]),
    ...Object.keys(groups).filter(k => !TRADE_ORDER.includes(k)).sort(),
  ];

  // Search
  const q = query.trim().toLowerCase();
  const activeList = tab === 'platform' ? platform : userTmpls;
  const searchResults = q
    ? activeList.filter(tmpl =>
        tmpl.name.toLowerCase().includes(q) ||
        tmpl.trade.toLowerCase().includes(q) ||
        (tmpl.description || '').toLowerCase().includes(q)
      )
    : [];

  const BTN = { width: 48, height: 48, border: 0, borderRadius: 24, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 };

  return (
    <div className="m-screen-2">

      {/* Compact sticky bar */}
      <div style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 28, background: HEADER_BG, padding: '10px 16px', paddingTop: 'max(10px, env(safe-area-inset-top))', display: 'flex', alignItems: 'center', gap: 10, borderRadius: '0 0 22px 22px', boxShadow: '0 4px 20px rgba(0,0,0,0.3)', transform: compactBar ? 'translateY(0)' : 'translateY(-110%)', transition: 'transform 0.22s cubic-bezier(0.4,0,0.2,1)', pointerEvents: compactBar ? 'auto' : 'none' }}>
        <button aria-label={t('backBtn')} onClick={() => router.back()} style={{ ...BTN, width: 40, height: 40, borderRadius: 20 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
        </button>
        <span style={{ flex: 1, fontSize: 16, fontWeight: 700, color: '#fff' }}>{t('title')}</span>
        {tab === 'user' && (
          <button onClick={openAddTemplate} aria-label={t('addTemplateBtn')} style={{ width: 36, height: 36, borderRadius: 18, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', marginRight: 4 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        )}
        {[
          { key: 'platform', label: t('tabPlatform') },
          { key: 'user',     label: t('tabMine')     },
        ].map(({ key, label }) => (
          <button key={key} onClick={() => { setTab(key); setQuery(''); }}
            style={{ height: 32, padding: '0 14px', borderRadius: 16, border: 0, cursor: 'pointer', fontSize: 12, fontWeight: 700, background: tab === key ? '#fff' : 'rgba(255,255,255,0.14)', color: tab === key ? '#0E1116' : 'rgba(255,255,255,0.7)' }}>
            {label}
          </button>
        ))}
      </div>

      {/* Scroll container */}
      <div ref={scrollRef} style={{ overflowY: 'auto', height: '100%', background: 'var(--m-canvas)',
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 80px)' }}>

        {/* Full header */}
        <header style={{ position: 'relative', overflow: 'hidden', boxSizing: 'border-box', padding: '18px 16px 0', paddingTop: 'max(18px, env(safe-area-inset-top))', borderRadius: '0 0 32px 32px', background: HEADER_BG, color: '#fff', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span aria-hidden="true" style={{ position: 'absolute', right: -80, top: -100, width: 280, height: 280, borderRadius: 140, background: 'rgba(255,255,255,0.07)', pointerEvents: 'none' }} />
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button aria-label={t('backBtn')} onClick={() => router.back()} style={BTN}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
            <span style={{ height: 36, padding: '0 14px', borderRadius: 18, fontSize: 13, fontWeight: 700, background: 'rgba(255,255,255,0.14)', display: 'inline-flex', alignItems: 'center', color: '#fff' }}>
              {tab === 'user'
                ? t('templateCount', { count: userTmpls.length })
                : platform.length > 0 ? t('templateCount', { count: platform.length }) : ''}
            </span>
            {tab === 'user' ? (
              <button onClick={openAddTemplate} aria-label={t('addTemplateBtn')} style={{ ...BTN, background: 'rgba(255,255,255,0.18)' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
              </button>
            ) : (
              <div style={{ width: 48 }} />
            )}
          </div>
          <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#C4860A' }}>
            {t('kicker')}
          </span>
          <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 32, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {t('title')}
          </h1>
          <div style={{ position: 'relative', display: 'flex', marginTop: 6, borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
            {[
              { key: 'platform', label: t('tabPlatform') },
              { key: 'user',     label: t('tabMine')     },
            ].map(({ key, label }) => (
              <button key={key} onClick={() => { setTab(key); setQuery(''); }}
                style={{ flex: 1, height: 46, background: 'transparent', border: 0, borderBottom: tab === key ? '2.5px solid #C4860A' : '2.5px solid transparent', marginBottom: -1, color: tab === key ? '#fff' : 'rgba(255,255,255,0.4)', fontSize: 14, fontWeight: 700, cursor: 'pointer', transition: 'color 0.15s, border-color 0.15s' }}>
                {label}
              </button>
            ))}
          </div>
        </header>

        {/* Content */}
        <div style={{ padding: '0 14px' }}>
          {/* Search bar */}
          <div style={{ position: 'relative', padding: '14px 0 16px' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8F9A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
              <circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>
            </svg>
            <input maxLength={LIMIT.search} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('searchPlaceholder')}
              style={{ width: '100%', boxSizing: 'border-box', height: 46, paddingLeft: 40, paddingRight: query ? 42 : 16, borderRadius: 14, border: 0, background: '#fff', fontSize: 15, fontWeight: 500, color: '#0E1116', outline: 'none', boxShadow: '0 2px 10px rgba(0,0,0,0.08)', WebkitAppearance: 'none', appearance: 'none' }}
            />
            {query && (
              <button onClick={() => setQuery('')} aria-label={t('closeBtn')}
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: '#E8E5DF', border: 0, borderRadius: '50%', width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#5A5F68" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            )}
          </div>

          {/* Platform tab */}
          {tab === 'platform' && (
            loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '48px 0' }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }}>
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
              </div>
            ) : q ? (
              searchResults.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 24px', color: '#8A8F9A' }}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" style={{ marginBottom: 10 }}><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
                  <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t('searchEmpty')}</p>
                </div>
              ) : <TileGrid templates={searchResults} onSelect={setSelected} t={t} showTrade={true} />
            ) : (
              orderedTrades.map((key) => {
                const tc = TRADE_COLOR[key] || TRADE_COLOR['általános'];
                const isOpen = openTrade === key;
                return (
                  <div key={key} style={{ marginBottom: 8 }}>
                    <button onClick={() => setOpenTrade(isOpen ? null : key)}
                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', height: 54, background: tc.bg, color: tc.fg, border: 0, borderRadius: isOpen ? '20px 20px 0 0' : '20px', cursor: 'pointer', textAlign: 'left', boxShadow: '0 4px 16px rgba(0,0,0,0.3)' }}>
                      <span style={{ width: 10, height: 10, borderRadius: 5, background: 'rgba(255,255,255,0.3)', flexShrink: 0 }} aria-hidden="true" />
                      <span style={{ flex: 1, fontSize: 15, fontWeight: 800, textTransform: 'capitalize', letterSpacing: '-0.01em' }}>{tradeLabel[key] || key}</span>
                      <span style={{ height: 22, padding: '0 10px', borderRadius: 11, background: 'rgba(255,255,255,0.18)', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                        {t('templateCount', { count: groups[key].length })}
                      </span>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                        style={{ transform: isOpen ? 'rotate(90deg)' : 'rotate(0)', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                        <path d="M9 18l6-6-6-6"/>
                      </svg>
                    </button>
                    {isOpen && (
                      <div style={{ borderRadius: '0 0 20px 20px', background: '#0D0F13', padding: 12, boxShadow: '0 6px 20px rgba(0,0,0,0.25)' }}>
                        <TileGrid templates={groups[key]} onSelect={setSelected} t={t} showTrade={false} />
                      </div>
                    )}
                  </div>
                );
              })
            )
          )}

          {/* My templates tab */}
          {tab === 'user' && (
            <>
              {q ? (
                  searchResults.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '48px 24px', color: '#8A8F9A' }}>
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" style={{ marginBottom: 10 }}><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
                      <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t('searchEmpty')}</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {searchResults.map(tmpl => (
                        <SuggestionCard key={tmpl.id} template={tmpl} onSelect={handleUserSelect} t={t} />
                      ))}
                    </div>
                  )
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>

                    {/* ── POD 1: Sablonok (finalized / approved only) ── */}
                    <div>
                      <button
                        type="button"
                        onClick={() => togglePod(1)}
                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', height: 68,
                          background: '#15181E', color: '#fff', border: 0,
                          borderRadius: openPod === 1 ? '20px 20px 0 0' : '20px',
                          cursor: 'pointer', textAlign: 'left',
                          boxShadow: openPod === 1 ? 'none' : '0 4px 16px rgba(0,0,0,0.3)' }}>
                        <span style={{ flex: 1, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('pod1Title')}</span>
                        <span style={{ height: 22, padding: '0 9px', borderRadius: 11, background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                          {t('templateCount', { count: finalTmpls.length })}
                        </span>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="2.5" strokeLinecap="round"
                          style={{ transform: openPod === 1 ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                          <path d="M9 18l6-6-6-6"/>
                        </svg>
                      </button>
                      {openPod === 1 && (
                        <div style={{ background: '#0D0F13', padding: '18px 14px 22px', borderRadius: '0 0 20px 20px', boxShadow: '0 6px 20px rgba(0,0,0,0.25)', minHeight: 72 }}>
                          {loading ? (
                            <div style={{ display: 'flex', justifyContent: 'center', padding: '24px 0' }}>
                              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }}>
                                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                              </svg>
                            </div>
                          ) : finalTmpls.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '24px 16px' }}>
                              {tier === 'free' ? (
                                <>
                                  <p style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: '#fff' }}>{t('pod1EmptyFreeTitle')}</p>
                                  <p style={{ margin: '0 0 16px', fontSize: 12, color: 'rgba(255,255,255,0.4)', lineHeight: 1.5 }}>{t('pod1EmptyFreeSub')}</p>
                                  <a href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'} style={{ display: 'inline-flex', alignItems: 'center', height: 40, padding: '0 20px', borderRadius: 20, background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>
                                    {t('upgradeCta')}
                                  </a>
                                </>
                              ) : (
                                <>
                                  <p style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: '#fff' }}>{t('pod1EmptyTitle')}</p>
                                  <p style={{ margin: '0 0 16px', fontSize: 12, color: 'rgba(255,255,255,0.4)', lineHeight: 1.4 }}>{t('pod1EmptySub')}</p>
                                  <button type="button" onClick={openAddTemplate}
                                    style={{ height: 40, padding: '0 20px', borderRadius: 20, border: 0, background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                                    {t('newTemplateBtn')}
                                  </button>
                                </>
                              )}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                              {finalTmpls.some(tmpl => tmpl.locked) && (
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 14px', borderRadius: 14, background: 'rgba(255,255,255,0.07)', marginBottom: 4 }}>
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="rgba(255,255,255,0.5)" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true"><path d="M17 11H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM12 17a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5-6V9a5 5 0 0 0-10 0v2H5V9a7 7 0 1 1 14 0v2h-2z"/></svg>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', lineHeight: 1.5, display: 'block' }}>
                                      {tier === 'free' ? t('lockedBannerFree') : t('lockedBanner', { count: finalTmpls.filter(tmpl => tmpl.locked).length })}
                                    </span>
                                    <a href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'} style={{ display: 'inline-flex', alignItems: 'center', marginTop: 8, height: 28, padding: '0 12px', borderRadius: 14, background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 11, fontWeight: 700, textDecoration: 'none' }}>
                                      {t('upgradeCta')}
                                    </a>
                                  </div>
                                </div>
                              )}
                              {finalTmpls.map(tmpl => (
                                <SuggestionCard key={tmpl.id} template={tmpl} onSelect={handleUserSelect} t={t} />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* ── POD 2: Generator + unapproved suggestions — always visible ── */}
                    {true && (
                      <div>
                        <button
                          type="button"
                          onClick={() => togglePod(2)}
                          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', height: 68,
                            background: '#1E3A5F', color: '#fff', border: 0,
                            borderRadius: openPod === 2 ? '20px 20px 0 0' : '20px',
                            cursor: 'pointer', textAlign: 'left',
                            boxShadow: openPod === 2 ? 'none' : '0 4px 16px rgba(0,0,0,0.3)' }}>
                          <span style={{ flex: 1, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('pod2Title')}</span>
                          {suggestions.length > 0 && (
                            <span style={{ height: 22, padding: '0 9px', borderRadius: 11, background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                              {t('pod2Count', { count: suggestions.length })}
                            </span>
                          )}
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="2.5" strokeLinecap="round"
                            style={{ transform: openPod === 2 ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                            <path d="M9 18l6-6-6-6"/>
                          </svg>
                        </button>
                        {openPod === 2 && (
                          <div style={{ background: '#0A1225', padding: '18px 14px 22px', borderRadius: '0 0 20px 20px', boxShadow: '0 6px 20px rgba(0,0,0,0.25)', display: 'flex', flexDirection: 'column', gap: 18 }}>
                            <AiGeneratorSection t={t} canUseAI={canUseAI} used={tier === 'basic' && aiGenerated} onGenerated={newTmpls => {
                                if (newTmpls.length) setAiGenerated(true);
                                setUserTmpls(prev => [...newTmpls, ...prev]);
                              }} />
                            {suggestions.length > 0 ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                <p style={{ margin: 0, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 16, fontWeight: 700, color: '#fff', letterSpacing: '-0.01em', paddingLeft: 2 }}>
                                  {t('suggestionsHeader')}
                                </p>
                                {suggestions.map(tmpl => (
                                  <SuggestionCard key={tmpl.id} template={tmpl} onSelect={openApprove} t={t} />
                                ))}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    )}

                    {/* ── POD 3: Sablon Ajánlások (placeholder) ── */}
                    <div>
                      <button
                        type="button"
                        onClick={() => togglePod(3)}
                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', height: 68,
                          background: '#1F2D3D', color: '#fff', border: 0,
                          borderRadius: openPod === 3 ? '20px 20px 0 0' : '20px',
                          cursor: 'pointer', textAlign: 'left',
                          boxShadow: openPod === 3 ? 'none' : '0 4px 16px rgba(0,0,0,0.3)' }}>
                        <span style={{ flex: 1, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('pod3Title')}</span>
                        <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                          {t('pod3Badge')}
                        </span>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2.5" strokeLinecap="round"
                          style={{ transform: openPod === 3 ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                          <path d="M9 18l6-6-6-6"/>
                        </svg>
                      </button>
                      {openPod === 3 && (
                        <div style={{ background: '#131C26', padding: 12, borderRadius: '0 0 20px 20px', boxShadow: '0 6px 20px rgba(0,0,0,0.25)' }}>
                          <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: '18px 16px', display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                            <div style={{ width: 40, height: 40, borderRadius: 20, background: 'rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                                <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                              </svg>
                            </div>
                            <p style={{ margin: 0, fontSize: 13, color: 'rgba(255,255,255,0.5)', lineHeight: 1.55 }}>
                              {t('pod3CardText')}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                  </div>
                )}
              </>
            )}
        </div>
      </div>

      {/* Template detail sheet (platform templates) */}
      {selected && (
        <TemplateDetailSheet
          template={selected}
          onClose={() => setSelected(null)}
          onDuplicate={handleDuplicate}
          canDuplicate={canDuplicate}
          t={t}
        />
      )}

      {/* Template form (create / edit user templates) */}
      {formOpen && (
        <TemplateFormSheet
          mode={formMode}
          template={formTemplate}
          platform={platform}
          onSave={handleSaveTemplate}
          onDelete={handleDeleteTemplate}
          onClose={() => setFormOpen(false)}
          onDuplicate={handleDuplicate}
          locked={!!formTemplate?.locked}
          t={t}
        />
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes ai-pulse { 0%,100%{opacity:0.7;transform:scale(1)} 50%{opacity:1;transform:scale(1.06)} }
        @keyframes shimmer { 0%{opacity:.45} 60%{opacity:1} 100%{opacity:.45} }
        input[type=search]::-webkit-search-cancel-button { display: none; }
      `}</style>
      <UpgradeModal isOpen={upgradeOpen} onClose={() => setUpgradeOpen(false)} />

      {/* Add-template upgrade sheet — shown when Free user taps the + button */}
      {addTmplUpgradeOpen && (
        <Sheet isOpen onClose={() => setAddTmplUpgradeOpen(false)} title={t('addTmplUpgradeTitle')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '4px 0 8px' }}>
            <p style={{ margin: 0, fontSize: 14, color: '#5A5F68', lineHeight: 1.6 }}>{t('addTmplUpgradeBody')}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 10, padding: '12px 14px', borderRadius: 14, background: '#F0EDE6' }}>
                <span style={{ fontSize: 20 }}>⭐</span>
                <div>
                  <p style={{ margin: '0 0 2px', fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('addTmplUpgradeBasicLabel')}</p>
                  <p style={{ margin: 0, fontSize: 12, color: '#5A5F68' }}>{t('addTmplUpgradeBasicDesc')}</p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, padding: '12px 14px', borderRadius: 14, background: '#F0EDE6' }}>
                <span style={{ fontSize: 20 }}>🚀</span>
                <div>
                  <p style={{ margin: '0 0 2px', fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('addTmplUpgradePremiumLabel')}</p>
                  <p style={{ margin: 0, fontSize: 12, color: '#5A5F68' }}>{t('addTmplUpgradePremiumDesc')}</p>
                </div>
              </div>
            </div>
          </div>
          <a
            href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'}
            onClick={() => setAddTmplUpgradeOpen(false)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 60, borderRadius: 30, background: 'var(--m-ink, #0E1116)', color: '#fff', fontSize: 15, fontWeight: 800, textDecoration: 'none', margin: '8px 0 0' }}
          >
            {t('addTmplUpgradeCta')}
          </a>
        </Sheet>
      )}
    </div>
  );
}
