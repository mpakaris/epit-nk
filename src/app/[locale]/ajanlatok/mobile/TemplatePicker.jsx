'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { groupEntriesBySections, TEMPLATE_SECTIONS } from '@/lib/templateSections';
import { formatMoney } from '@/lib/constants';
import Sheet from '@/components/mobile/Sheet';
import { TYPE_META } from '@/components/mobile/itemTypeUi';
import { apiFetch } from '@/lib/apiFetch';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { pickableTemplates } from '@/lib/templateAccess';

const TRADE_ORDER = [
  'burkoló','festő','gipszkartonos','kőműves',
  'vízszerelő','villanyszerelő','ács','általános',
];
const TRADE_COLOR = {
  'burkoló':        '#C2410C',
  'festő':          '#7E22CE',
  'gipszkartonos':  '#1D4ED8',
  'kőműves':        '#B91C1C',
  'vízszerelő':     '#0369A1',
  'villanyszerelő': '#B45309',
  'ács':            '#15803D',
  'általános':      '#374151',
};
const tradeColor = (key) => TRADE_COLOR[key] || TRADE_COLOR['általános'];

const SECTION_COLOR = Object.fromEntries(TEMPLATE_SECTIONS.map(s => [s.key, s.color]));

function EntryLine({ entry, userCurrency, hidePrices }) {
  const m = TYPE_META[entry.entry_type] || TYPE_META.other;
  const amount = Math.round((entry.qty_rate ?? 1) * (entry.suggested_price_huf ?? 0));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderTop: '1px solid #ECEAE4' }}>
      <span style={{ width: 7, height: 7, borderRadius: 4, background: m.fg, flexShrink: 0 }} />
      <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {entry.name}
      </span>
      {!hidePrices && amount > 0 && (
        <span style={{ fontSize: 13, fontWeight: 700, color: '#5A5F68', flexShrink: 0 }}>
          {formatMoney(amount, userCurrency)}
        </span>
      )}
    </div>
  );
}

function TemplateCard({ template, locale, isOpen, onToggle, initialEntryCount, onApply, applying, tM, hidePrices, accentColor }) {
  const [confirming, setConfirming] = useState(false);
  const userCurrency = 'Ft';
  const entryCount = (template.template_entries || []).length;
  const sections = useMemo(
    () => groupEntriesBySections(template.template_entries || [], template, locale).filter(s => s.entries.length > 0),
    [template, locale]
  );

  const handleApply = () => {
    if (initialEntryCount === 0) { onApply(template.id, 'append'); return; }
    setConfirming(true);
  };

  return (
    <div style={{ borderRadius: 14, background: '#F7F5EF', overflow: 'hidden', flexShrink: 0 }}>
      {/* Pod header */}
      <button type="button" onClick={() => { setConfirming(false); onToggle(); }}
        style={{ width: '100%', minHeight: 48, boxSizing: 'border-box', padding: '10px 14px', border: 0, background: 'transparent', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', flex: 1, lineHeight: 1.3 }}>{template.name}</span>
        <span style={{ fontSize: 11, fontWeight: 700, color: '#8A8F97', flexShrink: 0 }}>{tM('roomItemsBadge', { count: entryCount })}</span>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#B0ADA6" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, transition: 'transform .2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
          <path d="M6 9l6 6 6-6"/>
        </svg>
      </button>
      {/* Expandable body */}
      <div className={`pod-anim${isOpen ? ' open' : ''}`}>
        <div>
          <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 2, borderTop: '1px solid #EDEBE5' }}>
            {sections.map(sec => {
              const bg = SECTION_COLOR[sec.key] || '#374151';
              return (
                <div key={sec.key} style={{ marginTop: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: bg, borderRadius: 8, padding: '4px 10px', marginBottom: 4 }}>
                    <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#fff', flex: 1 }}>{sec.name}</span>
                    <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.65)' }}>{sec.entries.length}</span>
                  </div>
                  <div style={{ paddingLeft: 10, borderLeft: `2px solid ${bg}44` }}>
                    {sec.entries.map(e => <EntryLine key={e.id} entry={e} userCurrency={userCurrency} hidePrices={hidePrices} />)}
                  </div>
                </div>
              );
            })}
            <div style={{ marginTop: 10 }}>
              {!confirming ? (
                <button type="button" onClick={handleApply} disabled={applying}
                  style={{ width: '100%', height: 44, border: 0, borderRadius: 22, background: accentColor || 'var(--m-offer, #6D3FD1)', color: '#fff', fontSize: 14, fontWeight: 700, cursor: applying ? 'default' : 'pointer', opacity: applying ? 0.6 : 1 }}>
                  {applying ? tM('templateApplying') : tM('templateApplyBtn')}
                </button>
              ) : (
                <>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68', textAlign: 'center', marginBottom: 8 }}>
                    {tM('templateExistingItems', { count: initialEntryCount })}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button type="button" onClick={() => setConfirming(false)} aria-label={tM('templateCancel')}
                      style={{ flexShrink: 0, width: 44, height: 44, border: 0, borderRadius: 22, background: '#EDEBE5', color: '#5A5F68', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
                    </button>
                    <button type="button" onClick={() => { setConfirming(false); onApply(template.id, 'append'); }} disabled={applying}
                      style={{ flex: 1, height: 44, border: 0, borderRadius: 22, background: '#fff', color: '#0E1116', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                      {tM('templateAppend')}
                    </button>
                    <button type="button" onClick={() => { setConfirming(false); onApply(template.id, 'replace'); }} disabled={applying}
                      style={{ flex: 1, height: 44, border: 0, borderRadius: 22, background: '#FDECEC', color: '#B71C1C', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                      {tM('templateReplace')}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TradePod({ tradeKey, label, templates, isOpen, onToggle, locale, initialEntryCount, onApply, applying, tM, hidePrices, accentColor }) {
  const [openTemplate, setOpenTemplate] = useState(null);
  const color = tradeColor(tradeKey);
  return (
    <div style={{ borderRadius: 20, overflow: 'hidden', background: '#fff', boxShadow: '0 1px 0 rgba(14,17,22,0.06), 0 4px 10px -6px rgba(14,17,22,0.12)', flexShrink: 0 }}>
      <button type="button" onClick={() => { setOpenTemplate(null); onToggle(); }}
        style={{ width: '100%', minHeight: 52, boxSizing: 'border-box', padding: '12px 16px', border: 0, background: 'transparent', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' }}>
        <span style={{ width: 10, height: 10, borderRadius: 5, background: color, flexShrink: 0 }} />
        <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', flex: 1 }}>{label}</span>
        <span style={{ fontSize: 12, color: '#8A8F97', fontWeight: 600 }}>{templates.length}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B0ADA6" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, transition: 'transform .2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
          <path d="M6 9l6 6 6-6"/>
        </svg>
      </button>
      <div className={`pod-anim${isOpen ? ' open' : ''}`}>
        <div>
          <div style={{ padding: '8px 10px 12px', display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid #EDEBE5' }}>
            {templates.map(tmpl => (
              <TemplateCard
                key={tmpl.id}
                template={tmpl}
                locale={locale}
                isOpen={openTemplate === tmpl.id}
                onToggle={() => setOpenTemplate(prev => prev === tmpl.id ? null : tmpl.id)}
                initialEntryCount={initialEntryCount}
                onApply={onApply}
                applying={applying}
                tM={tM}
                hidePrices={hidePrices}
                accentColor={accentColor}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TemplatePicker({ quoteId, sectionId, initialEntryCount, onClose, onApplied, applyFn, hidePrices = false, accentColor }) {
  const tM = useTranslations('mobilePods');
  const locale = useLocale();
  const {  } = useApp();
  const router = useRouter();

  const [tab,       setTab]       = useState('platform');
  const [openTrade, setOpenTrade] = useState(null);
  const [data,      setData]      = useState({ platform: [], user: [] });
  const { allowed: canUseOwn } = useFeatureGate('templates_manual');
  const [loading,   setLoading]   = useState(true);
  const [applying,     setApplying]     = useState(false);
  const [alertMsg,     setAlertMsg]     = useState(null);
  const [noDimsWarning,setNoDimsWarning]= useState(false);

  useEffect(() => {
    apiFetch('/api/sablonok')
      .then(r => r.ok ? r.json() : { platform: [], user: [] })
      .then(d => setData({ platform: d.platform || [], user: d.user || [] }))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const grouped = useMemo(() => {
    const list = tab === 'platform' ? data.platform : pickableTemplates(data.user, canUseOwn);
    const groups = {};
    for (const tmpl of list) {
      const key = tmpl.trade_key || tmpl.trade || 'általános';
      if (!groups[key]) groups[key] = { key, label: tmpl.trade, templates: [] };
      groups[key].templates.push(tmpl);
    }
    return TRADE_ORDER
      .filter(k => groups[k])
      .concat(Object.keys(groups).filter(k => !TRADE_ORDER.includes(k)))
      .map(k => groups[k]);
  }, [tab, data]);

  const handleApply = async (templateId, mode) => {
    setApplying(true);
    try {
      if (applyFn) {
        const allTemplates = [...data.platform, ...pickableTemplates(data.user, canUseOwn)];
        const tmpl = allTemplates.find(t => t.id === templateId);
        await applyFn(tmpl?.template_entries || [], mode);
        onClose();
        return;
      }
      const res = await apiFetch(`/api/quotes/${quoteId}/sections/${sectionId}/apply-template`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ template_id: templateId, mode }),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({}));
        setAlertMsg(error || 'Hiba történt. Kérjük, próbáld újra.');
        return;
      }
      const { hasDimensions } = await res.json();
      await onApplied();
      if (hasDimensions === false) {
        setNoDimsWarning(true);
      } else {
        onClose();
      }
    } catch {
      setAlertMsg('Hiba történt. Kérjük, próbáld újra.');
    } finally {
      setApplying(false);
    }
  };

  const TAB_STYLE = (active) => ({
    flex: 1, height: 38, border: 0, borderRadius: 19,
    background: active ? '#fff' : 'transparent',
    color: active ? '#0E1116' : '#5A5F68',
    fontSize: 13, fontWeight: 700, cursor: 'pointer',
    transition: 'background 0.15s, color 0.15s',
  });

  return (
    <Sheet onClose={onClose} ariaLabel={tM('templatePickerTitle')} height="92svh" maxHeight="92svh" variant="flex">
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>

      {/* Sticky header: title + tabs */}
      <div style={{ flexShrink: 0, padding: '10px 16px 12px', background: 'var(--m-sheet, #F5F5F5)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 23, fontWeight: 700, color: '#0E1116' }}>
            {tM('templatePickerTitle')}
          </span>
          <button type="button" onClick={onClose} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
        </div>
        <div style={{ display: 'flex', background: 'rgba(0,0,0,0.08)', borderRadius: 22, padding: 3, gap: 2 }}>
          <button type="button" style={TAB_STYLE(tab === 'platform')} onClick={() => { setTab('platform'); setOpenTrade(null); }}>
            {tM('templateTabDefault')}
          </button>
          <button type="button" style={TAB_STYLE(tab === 'user')} onClick={() => { setTab('user'); setOpenTrade(null); }}>
            {tM('templateTabMy')}
          </button>
        </div>
      </div>{/* end sticky header */}

      {/* Scrollable content */}
      <div className="scroll-y-hidden" style={{ flex: 1, minHeight: 0, padding: '8px 16px calc(24px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 10 }}>

      {/* Success confirmation when no dimensions — positive tone, not an error */}
      {noDimsWarning && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '24px 4px', alignItems: 'center', textAlign: 'center', flexShrink: 0 }}>
          <div style={{ width: 56, height: 56, borderRadius: 28, background: '#D1FAE5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#0E1116', marginBottom: 8 }}>{tM('templateNoDimsTitle')}</div>
            <div style={{ fontSize: 14, color: '#5A5F68', lineHeight: 1.6 }}>{tM('templateNoDimsBody')}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ width: '100%', height: 52, border: 0, borderRadius: 26, background: '#0E1116', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}
          >
            {tM('templateNoDimsOk')}
          </button>
        </div>
      )}

      {alertMsg && !noDimsWarning && (
        <div style={{ padding: '10px 14px', borderRadius: 14, background: '#FDECEC', color: '#B71C1C', fontSize: 14, fontWeight: 600, flexShrink: 0 }}>
          {alertMsg}
        </div>
      )}

      {/* Loading skeletons */}
      {!noDimsWarning && loading && [0,1,2].map(i => (
        <div key={i} style={{ height: 56, borderRadius: 20, background: '#EDEBE5', animation: 'pulse 1.4s infinite', flexShrink: 0 }} />
      ))}

      {/* Platform / User tab content */}
      {!noDimsWarning && !loading && tab === 'platform' && grouped.map(g => (
        <TradePod
          key={g.key}
          tradeKey={g.key}
          label={g.label}
          templates={g.templates}
          isOpen={openTrade === g.key}
          onToggle={() => setOpenTrade(prev => prev === g.key ? null : g.key)}
          locale={locale}
          initialEntryCount={initialEntryCount}
          onApply={handleApply}
          applying={applying}
          tM={tM}
          hidePrices={hidePrices}
          accentColor={accentColor}
        />
      ))}

      {!noDimsWarning && !loading && tab === 'user' && (
        grouped.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '32px 16px', textAlign: 'center', flexShrink: 0 }}>
            <div style={{ width: 64, height: 64, borderRadius: 32, background: '#EDEBE5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#B0ADA6" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M12 11v6M9 14h6"/></svg>
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#0E1116', marginBottom: 6 }}>{tM('templateEmptyMy')}</div>
              <div style={{ fontSize: 13, color: '#5A5F68', lineHeight: 1.5 }}>
                Készíts saját sablonokat a leggyakoribb munkáidhoz, hogy gyorsan feltölthesd az ajánlataid.
              </div>
            </div>
            <button
              type="button"
              onClick={() => { onClose(); router.push('/sablonok'); }}
              style={{ height: 52, padding: '0 24px', border: 0, borderRadius: 26, background: '#fff', color: '#0E1116', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
            >
              {tM('templateCreateFirst')}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
            </button>
          </div>
        ) : (
          grouped.map(g => (
            <TradePod
              key={g.key}
              tradeKey={g.key}
              label={g.label}
              templates={g.templates}
              isOpen={openTrade === g.key}
              onToggle={() => setOpenTrade(prev => prev === g.key ? null : g.key)}
              locale={locale}
              initialEntryCount={initialEntryCount}
              onApply={handleApply}
              applying={applying}
              tM={tM}
            />
          ))
        )
      )}

      </div>{/* end scrollable content */}
      </div>{/* end flex wrapper */}
    </Sheet>
  );
}
