'use client';

import { ChevronRight, Check, Loader2, CheckCircle2, Search, ChevronLeft } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import Modal from '@/components/Modal';
import { ITEM_TYPE_COLORS, ITEM_TYPE_LABEL_KEYS } from '@/app/[locale]/felmeres/[id]/components/itemTypes';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { pickableTemplates } from '@/lib/templateAccess';

// ── ApplyTemplateModal ────────────────────────────────────────────────────────
export const TMPL_TRADE_ORDER = ['burkoló', 'festő', 'gipszkartonos', 'kőműves', 'vízszerelő', 'villanyszerelő', 'ács', 'általános'];

export function TemplateRowDesktop({ tmpl, onSelect, border }) {
  const count = (tmpl.template_entries || []).length;
  return (
    <button
      type="button"
      className="dk-sr"
      onClick={() => onSelect(tmpl)}
      style={{ minHeight: 50, padding: '0 2px', borderTopWidth: border ? 1 : 0, borderTopStyle: 'solid', borderTopColor: '#EDEBE5', borderRadius: 0 }}
    >
      <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: '#0E1116', textAlign: 'left' }}>{tmpl.name}</span>
      <span style={{ fontSize: 13, color: '#8A8F97', flexShrink: 0, marginRight: 4 }}>{count}×</span>
      <ChevronRight size={16} style={{ color: '#C0BDB8', flexShrink: 0 }} aria-hidden="true" />
    </button>
  );
}

export function ApplyTemplateModal({ isOpen, onClose, surveyId, entryId }) {
  const tM = useTranslations('mobilePods');
  const t  = useTranslations('surveyDetail');
  const { createSurveyItem } = useApp();

  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState(false);
  const [platform,     setPlatform]     = useState([]);
  const [userTmpls,    setUserTmpls]    = useState([]);
  const { allowed: canUseOwn } = useFeatureGate('templates_manual');
  const [tab,          setTab]          = useState('platform');
  const [query,        setQuery]        = useState('');
  const [preview,      setPreview]      = useState(null);
  const [applying,     setApplying]     = useState(false);
  const [appliedCount, setAppliedCount] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true); setError(false); setPreview(null);
    setTab('platform'); setQuery(''); setAppliedCount(0);
    apiFetch('/api/sablonok', { quiet: true })
      .then(r => r.json())
      .then(data => { setPlatform(data.platform || []); setUserTmpls(data.user || []); })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [isOpen]);

  const handleApply = async (template) => {
    const entries = template.template_entries || [];
    if (!entries.length) return;
    setApplying(true);
    try {
      await Promise.allSettled(
        entries.map(e => createSurveyItem(surveyId, {
          entry_id: entryId,
          description: e.name,
          entry_type: e.entry_type,
          quantity: e.qty_rate || null,
          unit: e.unit || null,
          source: 'manual',
          is_confirmed: true,
        }).catch(() => {}))
      );
      setAppliedCount(c => c + entries.length);
      setPreview(null);
    } catch {}
    setApplying(false);
  };

  const activeList = tab === 'platform' ? platform : pickableTemplates(userTmpls, canUseOwn);
  const q = query.trim().toLowerCase();
  const filtered = q
    ? activeList.filter(tmpl => tmpl.name.toLowerCase().includes(q) || (tmpl.trade || '').toLowerCase().includes(q))
    : activeList;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={tM('itemsTemplatePickerTitle')} maxWidth="500px">

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        {[{ key: 'platform', label: tM('itemsTabPlatform') }, { key: 'user', label: tM('itemsTabMine') }].map(({ key, label }) => (
          <button key={key} type="button"
            className={`dk-btn ${tab === key ? 'dk-btn-dark' : 'dk-btn-l'}`}
            onClick={() => { setTab(key); setQuery(''); setPreview(null); }}
            style={{ height: 36, padding: '0 16px' }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Search */}
      {!preview && (
        <div style={{ position: 'relative', marginBottom: 14 }}>
          <Search size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#8A8F9A', pointerEvents: 'none' }} aria-hidden="true" />
          <input maxLength={LIMIT.search} className="dk-input" type="search" value={query} onChange={e => setQuery(e.target.value)}
            placeholder={tM('itemsTemplateSearch')}
            style={{ paddingLeft: 42, background: '#F4F5F8', boxShadow: 'none' }} />
        </div>
      )}

      {/* Applied banner */}
      {appliedCount > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 12, background: '#E7F4EC', border: '1px solid #A7F3D0', fontSize: 14, fontWeight: 700, color: '#14532D', marginBottom: 14 }}>
          <CheckCircle2 size={16} aria-hidden="true" />
          {tM('itemsTemplateApplied', { count: appliedCount })}
        </div>
      )}

      {/* ── Preview mode ── */}
      {preview ? (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <button type="button" className="dk-btn dk-btn-l" onClick={() => setPreview(null)}
              style={{ width: 36, height: 36, padding: 0, justifyContent: 'center', borderRadius: 18, flexShrink: 0 }}>
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 18, fontWeight: 700, color: '#0E1116' }}>
              {preview.name}
            </span>
          </div>

          <div style={{ border: '1px solid #EDEBE5', borderRadius: 14, overflow: 'hidden', marginBottom: 16 }}>
            {[...(preview.template_entries || [])].sort((a, b) => a.sort_order - b.sort_order).map((e, i) => {
              const tc2 = ITEM_TYPE_COLORS[e.entry_type] || ITEM_TYPE_COLORS.other;
              return (
                <div key={e.id || i} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 12, alignItems: 'center', padding: '10px 14px', borderTop: i > 0 ? '1px solid #F4F5F8' : 'none', background: i % 2 === 1 ? '#FAFAF9' : '#fff' }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: '#0E1116' }}>{e.name}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#5A5F68', whiteSpace: 'nowrap' }}>
                    {e.qty_rate != null ? `${e.qty_rate} ` : ''}{e.unit || ''}
                  </span>
                  <span style={{ height: 22, padding: '0 8px', borderRadius: 11, background: tc2.bg, color: tc2.color, border: `1px solid ${tc2.border}`, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                    {t(ITEM_TYPE_LABEL_KEYS[e.entry_type] || 'itemsTypeOther')}
                  </span>
                </div>
              );
            })}
          </div>

          <button type="button" className="dk-btn dk-btn-dark" onClick={() => handleApply(preview)} disabled={applying}
            style={{ width: '100%', justifyContent: 'center', gap: 8, opacity: applying ? 0.6 : 1 }}>
            {applying
              ? <><Loader2 size={15} className="animate-spin" aria-hidden="true" />{tM('itemsTemplateApplying')}</>
              : <><Check size={15} aria-hidden="true" />{tM('itemsTemplateApplyBtn')}</>}
          </button>
        </>
      ) : (
        <>
          {loading && (
            <div style={{ padding: '32px 0', display: 'flex', justifyContent: 'center' }}>
              <Loader2 size={24} className="animate-spin" style={{ color: '#8A8F9A' }} aria-hidden="true" />
            </div>
          )}
          {!loading && error && (
            <div style={{ padding: '20px 0', textAlign: 'center', fontSize: 14, fontWeight: 600, color: '#B71C1C' }}>
              {tM('itemsTemplateLoadError')}
            </div>
          )}
          {!loading && !error && filtered.length === 0 && (
            <div style={{ padding: '32px 0', textAlign: 'center', fontSize: 14, fontWeight: 600, color: '#5A5F68' }}>
              {q ? tM('itemsTemplateNoResults') : tM('itemsTemplateEmpty')}
            </div>
          )}
          {!loading && !error && filtered.length > 0 && (
            tab === 'platform' && !q ? (
              (() => {
                const groups = {}, tradeLabel = {};
                for (const tmpl of filtered) {
                  const key = tmpl.trade_key || tmpl.trade;
                  if (!groups[key]) groups[key] = [];
                  groups[key].push(tmpl);
                  tradeLabel[key] = tmpl.trade;
                }
                const orderedKeys = [
                  ...TMPL_TRADE_ORDER.filter(k => groups[k]),
                  ...Object.keys(groups).filter(k => !TMPL_TRADE_ORDER.includes(k)).sort(),
                ];
                return orderedKeys.map(key => (
                  <div key={key}>
                    <div style={{ padding: '10px 0 4px', fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#8A8F97' }}>
                      {tradeLabel[key]}
                    </div>
                    {groups[key].map((tmpl, i) => (
                      <TemplateRowDesktop key={tmpl.id} tmpl={tmpl} onSelect={setPreview} border={i > 0} />
                    ))}
                  </div>
                ));
              })()
            ) : (
              filtered.map((tmpl, i) => (
                <TemplateRowDesktop key={tmpl.id} tmpl={tmpl} onSelect={setPreview} border={i > 0} />
              ))
            )
          )}
        </>
      )}
    </Modal>
  );
}
