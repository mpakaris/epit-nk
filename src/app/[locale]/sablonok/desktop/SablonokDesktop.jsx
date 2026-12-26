'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { podColor } from '@/lib/podColor';
import UpgradeModal from '@/components/UpgradeModal';
import { Plus, Search, Star, Images } from 'lucide-react';
import { GalleryModal } from './TemplateTools';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { TemplateDetailModal } from './TemplateDetailModal';
import { TemplateFormModal } from './TemplateFormModal';
import { TRADE_ORDER, TRADE_COLOR } from './sablonShared';

// ─── Constants ───────────────────────────────────────────────────────────────

// ─── TemplateTile ─────────────────────────────────────────────────────────────

function TemplateTile({ template, onSelect, t, showTrade = false }) {
  const tc = TRADE_COLOR[template.trade_key || template.trade] || TRADE_COLOR['általános'];
  const entries  = template.template_entries || [];
  const nLabour  = entries.filter(e => e.entry_type === 'labour').length;
  const nMat     = entries.filter(e => e.entry_type === 'material').length;

  return (
    <button
      onClick={() => onSelect(template)}
      style={{
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        padding: '16px 14px 14px', borderRadius: 20, border: 0,
        background: '#fff', textAlign: 'left', cursor: 'pointer', minHeight: 112, width: '100%',
        boxShadow: 'inset 0 1px 0 #fff, 0 10px 20px -10px rgba(0,0,0,0.5), 0 2px 4px -1px rgba(0,0,0,0.2)',
        transition: 'transform 0.12s, box-shadow 0.12s',
      }}
      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = 'inset 0 1px 0 #fff, 0 14px 24px -10px rgba(0,0,0,0.6), 0 3px 6px -2px rgba(0,0,0,0.25)'; }}
      onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = 'inset 0 1px 0 #fff, 0 10px 20px -10px rgba(0,0,0,0.5), 0 2px 4px -1px rgba(0,0,0,0.2)'; }}
    >
      <span style={{ fontSize: 14, fontWeight: 800, color: '#0E1116', lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
        {template.name}
      </span>
      <div style={{ display: 'flex', gap: 5, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {showTrade && (
          <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: tc.bg, color: tc.fg, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {template.trade}
          </span>
        )}
        <span style={{ height: 20, padding: '0 7px', borderRadius: 10, background: '#0D336E', color: '#D0E6FF', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
          {t('labourCount', { count: nLabour })}
        </span>
        <span style={{ height: 20, padding: '0 7px', borderRadius: 10, background: '#1A4E28', color: '#D4F0DC', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
          {t('materialCount', { count: nMat })}
        </span>
      </div>
    </button>
  );
}

// ─── TileGrid ─────────────────────────────────────────────────────────────────

function TileGrid({ templates, onSelect, t, showTrade = false }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
      {templates.map(tmpl => (
        <TemplateTile key={tmpl.id} template={tmpl} onSelect={onSelect} t={t} showTrade={showTrade} />
      ))}
    </div>
  );
}

// ─── TemplateDetailModal ──────────────────────────────────────────────────────

// ─── EntryFormModal ───────────────────────────────────────────────────────────

// ─── TemplateFormModal ────────────────────────────────────────────────────────

// ─── Main desktop component ───────────────────────────────────────────────────

export default function SablonokDesktop() {
  const t = useTranslations('sablonok');
  const { activeCollectiveId, contextSwitching } = useApp();
  const { allowed: canOwn } = useFeatureGate('templates_own');
  const { allowed: canDuplicate } = useFeatureGate('templates_duplicate');
  const { allowed: canUseAI } = useFeatureGate('ai_prompts', { inCollective: false });
  const { allowed: canGenerate, tier } = useFeatureGate('templates_ai', { inCollective: false });
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [usedOnce, setUsedOnce] = useState(false);

  const [platform, setPlatform]   = useState([]);
  const [userTmpls, setUserTmpls] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [tab, setTab]             = useState('platform');
  const [selected, setSelected]   = useState(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [query, setQuery]         = useState('');
  const [openTrade, setOpenTrade] = useState(null);
  const [formOpen,     setFormOpen]     = useState(false);
  const [formMode,     setFormMode]     = useState('create');
  const [formTemplate, setFormTemplate] = useState(null);

  function openCreate() { setFormTemplate(null); setFormMode('create'); setFormOpen(true); }
  function openEdit(tmpl) {
    if (tmpl.locked) { setUpgradeOpen(true); return; }
    setFormTemplate(tmpl); setFormMode(tmpl.source === 'ai_generated' ? 'approve' : 'edit'); setFormOpen(true);
  }

  function refresh() { setRefreshKey(k => k + 1); }

  async function handleSaveTemplate(fields, id, approve = false) {
    const res = await apiFetch(id ? `/api/sablonok/${id}` : '/api/sablonok', {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(approve ? { ...fields, source: 'manual' } : fields),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      if (d.limit_reached) { setUpgradeOpen(true); return; }
      throw new Error(d.error);
    }
    refresh();
  }

  async function handleDeleteTemplate(id) {
    const res = await apiFetch(`/api/sablonok/${id}`, { method: 'DELETE' });
    if (!res.ok) { const d = await res.json(); throw new Error(d.error); }
    refresh();
  }

  async function handleDuplicate(template) {
    const entries = (template.template_entries || []).map(e => ({
      name: e.name,
      entry_type: e.entry_type,
      unit: e.unit,
      qty_formula: e.qty_formula || 'area',
      qty_rate: e.qty_rate ?? 1,
      suggested_price_huf: e.suggested_price_huf ?? null,
      section: e.section || 'fo_munka',
      pricing_product_id: e.pricing_product_id ?? null,
      pricing_product_name: e.pricing_product_name ?? null,
    }));
    const res = await apiFetch('/api/sablonok', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: `${template.name}_copy`, trade: template.trade_key || template.trade || 'általános', entries, source: 'duplicated' }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      if (d.limit_reached) { setUpgradeOpen(true); return; }
      throw new Error(d.error || 'Hiba történt');
    }
    refresh();
    setTab('user');
    setSelected(null);
    setFormOpen(false);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res  = await apiFetch('/api/sablonok');
        const data = await res.json();
        if (!cancelled && res.ok) {
          setPlatform(data.platform || []);
          setUserTmpls(data.user || []);
          setUsedOnce(!!data.ai_templates_generated);
        }
      } catch {}
      finally { if (!cancelled) setLoading(false); }
    }
    load();
    return () => { cancelled = true; };
  }, [refreshKey]);

  // Group by trade for platform tab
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

  const q = query.trim().toLowerCase();
  const activeList = tab === 'platform' ? platform : userTmpls;
  const searchResults = q
    ? activeList.filter(tmpl =>
        tmpl.name.toLowerCase().includes(q) ||
        tmpl.trade.toLowerCase().includes(q) ||
        (tmpl.description || '').toLowerCase().includes(q)
      )
    : [];

  const wsStyle = activeCollectiveId
    ? { '--dk-c': podColor(activeCollectiveId).deep, '--dk-deep': podColor(activeCollectiveId).deep }
    : {};

  const tabCount = tab === 'platform' ? platform.length : userTmpls.length;

  return (
    <div className="dk-page dk-mod-templates" style={wsStyle}>

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <header className="dk-mh">
        <span className="dk-gl" aria-hidden="true" />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="dk-kick">{t('desktop.kicker')}</span>
          <h1 className="dk-h1">{t('title')}</h1>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <label style={{ position: 'relative', display: 'block' }}>
            <span style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: '#5A5F68', display: 'flex', pointerEvents: 'none' }}>
              <Search size={18} aria-hidden="true" />
            </span>
            <input maxLength={LIMIT.search}
              type="search"
              className="dk-input"
              placeholder={t('searchPlaceholder')}
              value={query}
              onChange={e => setQuery(e.target.value)}
              style={{ paddingLeft: 40, width: 240, borderRadius: 23, height: 44 }}
            />
          </label>
          {tab === 'user' && (
            <button className="dk-btn dk-btn-g" onClick={() => (canGenerate && !(tier === 'basic' && usedOnce) ? setGalleryOpen(true) : setUpgradeOpen(true))}>
              <Images size={18} aria-hidden="true" />
              {t('galleryOpenBtn')}
            </button>
          )}
          {tab === 'user' && canOwn && (
            <button className="dk-btn dk-btn-w" onClick={openCreate}>
              <Plus size={18} aria-hidden="true" />
              {t('addTemplateBtn')}
            </button>
          )}
        </div>
      </header>

      {/* ── Body ────────────────────────────────────────────────────────────── */}
      <div className="dk-body" style={{ background: 'var(--dk-deep)', padding: '20px 28px 28px' }}>
        {contextSwitching ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 200 }}>
            <div className="dk-ws-spinner" />
          </div>
        ) : (
          <>
            {/* Tab bar */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
              {[
                { key: 'platform', label: t('tabPlatform') },
                { key: 'user',     label: t('tabMine') },
              ].map(({ key, label }) => (
                <button
                  key={key}
                  className="dk-chip"
                  onClick={() => { setTab(key); setQuery(''); }}
                  style={{
                    background: key === tab ? '#fff' : 'rgba(255,255,255,0.1)',
                    color: key === tab ? '#0E1116' : 'rgba(255,255,255,0.65)',
                    border: 'none',
                  }}
                >
                  {label}
                </button>
              ))}
              {!loading && tabCount > 0 && (
                <span style={{ marginLeft: 4, alignSelf: 'center', fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.4)' }}>
                  {t('templateCount', { count: tabCount })}
                </span>
              )}
            </div>

            {/* ── Platform tab ── */}
            {tab === 'platform' && (
              loading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '64px 0' }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }}>
                    <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                  </svg>
                </div>
              ) : q ? (
                searchResults.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '64px 24px', color: 'rgba(255,255,255,0.4)' }}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" style={{ marginBottom: 10 }}><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
                    <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t('searchEmpty')}</p>
                  </div>
                ) : (
                  <TileGrid templates={searchResults} onSelect={setSelected} t={t} showTrade />
                )
              ) : (
                orderedTrades.map((key) => {
                  const tc = TRADE_COLOR[key] || TRADE_COLOR['általános'];
                  const isOpen = openTrade === key;
                  return (
                    <div key={key} style={{ marginBottom: 8 }}>
                      <button
                        onClick={() => setOpenTrade(isOpen ? null : key)}
                        style={{
                          width: '100%', display: 'flex', alignItems: 'center', gap: 14,
                          padding: '0 20px', height: 60, boxSizing: 'border-box',
                          background: tc.bg, color: tc.fg,
                          border: 0,
                          borderRadius: isOpen ? '20px 20px 0 0' : '20px',
                          cursor: 'pointer', textAlign: 'left',
                          boxShadow: '0 4px 20px rgba(0,0,0,0.35)',
                        }}
                      >
                        <span style={{ width: 12, height: 12, borderRadius: 6, background: 'rgba(255,255,255,0.3)', flexShrink: 0 }} aria-hidden="true" />
                        <span style={{ flex: 1, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 16, fontWeight: 800, textTransform: 'capitalize', letterSpacing: '-0.01em' }}>
                          {tradeLabel[key] || key}
                        </span>
                        <span style={{ height: 24, padding: '0 12px', borderRadius: 12, background: 'rgba(255,255,255,0.18)', fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                          {t('templateCount', { count: groups[key].length })}
                        </span>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                          style={{ transform: isOpen ? 'rotate(90deg)' : 'rotate(0)', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                          <path d="M9 18l6-6-6-6"/>
                        </svg>
                      </button>
                      {isOpen && (
                        <div style={{ borderRadius: '0 0 20px 20px', background: '#EDEBE5', padding: 16, boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
                          <TileGrid templates={groups[key]} onSelect={setSelected} t={t} showTrade={false} />
                        </div>
                      )}
                    </div>
                  );
                })
              )
            )}

            {/* ── My templates tab ── */}
            {tab === 'user' && (
              canOwn ? (
                q ? (
                  searchResults.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '64px 24px', color: 'rgba(255,255,255,0.4)' }}>
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" style={{ marginBottom: 10 }}><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
                      <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t('searchEmpty')}</p>
                    </div>
                  ) : (
                    <TileGrid templates={searchResults} onSelect={openEdit} t={t} showTrade />
                  )
                ) : (<>
                {userTmpls.some(x => x.source === 'ai_generated') && (
                  <section style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <h2 style={{ fontSize: 15, fontWeight: 800, color: '#fff', margin: 0 }}>{t('suggestionsHeader')}</h2>
                    <TileGrid templates={userTmpls.filter(x => x.source === 'ai_generated')} onSelect={openEdit} t={t} showTrade />
                  </section>
                )}
                {userTmpls.length === 0 ? (
                  <div className="dk-card" style={{ padding: '48px 24px', textAlign: 'center', maxWidth: 400, margin: '0 auto' }}>
                    <div style={{ fontSize: 40, marginBottom: 12 }}>📋</div>
                    <p style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 800, color: '#0E1116', fontFamily: "'Bricolage Grotesque', sans-serif" }}>{t('emptyUserTitle')}</p>
                    <p style={{ margin: '0 0 20px', fontSize: 13, color: '#5A5F68' }}>{t('emptyUserSubtitle')}</p>
                    <button onClick={openCreate} className="dk-btn dk-btn-dark" style={{ margin: '0 auto' }}>
                      <Plus size={16} /> {t('newTemplateBtn')}
                    </button>
                  </div>
                ) : (
                  <TileGrid templates={userTmpls.filter(x => x.source !== 'ai_generated')} onSelect={openEdit} t={t} />
                )}
                </>)
              ) : (
                <div className="dk-card" style={{ padding: '36px 28px', textAlign: 'center', maxWidth: 400, margin: '0 auto' }}>
                  <div style={{ width: 48, height: 48, borderRadius: 24, background: '#FFF8E1', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                    <Star size={24} color="#F59E0B" />
                  </div>
                  <p style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 800, color: '#0E1116', fontFamily: "'Bricolage Grotesque', sans-serif" }}>{t('premiumTitle')}</p>
                  <p style={{ margin: '0 0 20px', fontSize: 13, color: '#5A5F68', lineHeight: 1.5 }}>{t('premiumSubtitle')}</p>
                  <a href={'/elofizetes'} className="dk-btn dk-btn-dark" style={{ display: 'inline-flex', textDecoration: 'none', margin: '0 auto' }}>
                    {t('premiumCta')}
                  </a>
                </div>
              )
            )}
          </>
        )}
      </div>

      {/* Template detail modal */}
      {selected && (
        <TemplateDetailModal
          template={selected}
          onClose={() => setSelected(null)}
          onDuplicate={canDuplicate ? handleDuplicate : () => setUpgradeOpen(true)}
          isPremium={canDuplicate}
          t={t}
        />
      )}

      {/* Template create/edit modal */}
      {formOpen && (
        <TemplateFormModal
          mode={formMode}
          template={formTemplate}
          platform={platform}
          canUseAI={canUseAI}
          onSave={handleSaveTemplate}
          onDelete={handleDeleteTemplate}
          onClose={() => setFormOpen(false)}
          onDuplicate={handleDuplicate}
          t={t}
        />
      )}

      {galleryOpen && <GalleryModal onClose={() => setGalleryOpen(false)} onGenerated={async () => refresh()} />}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <UpgradeModal isOpen={upgradeOpen} onClose={() => setUpgradeOpen(false)} />
    </div>
  );
}
