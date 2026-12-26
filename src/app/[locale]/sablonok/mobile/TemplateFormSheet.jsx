'use client';

import { useState } from 'react';
import { useLocale } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { TEMPLATE_SECTIONS, groupEntriesBySections, getSectionName } from '@/lib/templateSections';
import Sheet from '@/components/mobile/Sheet';
import { useScrollLock } from '@/hooks/useScrollLock';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { ENTRY_TYPE_COLOR, ENTRY_TYPE_TKEY, TYPE_META_FORM, TRADE_LABEL_KEY as TRADE_I18N_KEY } from '@/lib/templateStyles';
import { HEADER_BG, TRADE_ORDER, TRADE_COLOR, sectionTint, FLD } from './sablonShared';
import { EntrySheet } from './EntrySheet';

export function StepHeader({ title, hasBack, onBack, onClose }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      {hasBack ? (
        <button type="button" onClick={onBack}
          style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
        </button>
      ) : <div style={{ width: 44 }} />}
      <span style={{ flex: 1, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, color: '#0E1116' }}>
        {title}
      </span>
      <button type="button" onClick={onClose}
        style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
  );
}

export function PrimaryBtn({ onClick, disabled, children }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      style={{ height: 60, border: 0, borderRadius: 30, background: disabled ? '#B9B5AA' : HEADER_BG, color: '#fff', fontSize: 17, fontWeight: 700, cursor: disabled ? 'default' : 'pointer', width: '100%' }}>
      {children}
    </button>
  );
}

export function TemplateFormSheet({ mode, template, platform = [], onSave, onDelete, onClose, onDuplicate, t, locked = false }) {
  const locale = useLocale();
  const { isDemoMode } = useApp();
  const [lockedUpgradeOpen, setLockedUpgradeOpen] = useState(false);
  useScrollLock(true); // always mounted when open; Sheet children handle their own lock too

  // Navigation stack — allows back-tracking through the stepper
  const initStep   = (mode === 'edit' || mode === 'approve') ? 'manual' : 'start';
  const isApprove  = mode === 'approve';
  const [stepStack, setStepStack] = useState([initStep]);
  const step = stepStack[stepStack.length - 1];
  const goTo = (s) => setStepStack(prev => [...prev, s]);
  const goBack = () => setStepStack(prev => prev.length > 1 ? prev.slice(0, -1) : prev);

  // Shared form state
  const [name,              setName]              = useState(template?.name || '');
  const [trade,             setTrade]             = useState(template?.trade || '');
  const [sectionNamesCustom, setSectionNamesCustom] = useState(template?.section_names || {});
  const [entries,           setEntries]           = useState(() =>
    [...(template?.template_entries || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  );

  // Dirty check — only relevant in edit mode
  const entrySnapshot = (arr) => arr.map(e =>
    `${e.name}|${e.entry_type}|${e.unit}|${e.qty_rate}|${e.suggested_price_huf ?? ''}|${e.section ?? ''}|${e.pricing_product_id ?? ''}`
  ).join(';');
  const isDirty = mode !== 'edit' || (
    name !== (template?.name || '') ||
    trade !== (template?.trade || '') ||
    JSON.stringify(sectionNamesCustom) !== JSON.stringify(template?.section_names || {}) ||
    entrySnapshot(entries) !== entrySnapshot([...(template?.template_entries || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)))
  );

  // Manual step — section expand state
  const [expandedSection, setExpandedSection] = useState('fo_munka');

  // Entry editing overlay
  const [entrySheet, setEntrySheet] = useState(null); // { section, entry: obj|null }

  // Section renaming
  const [renamingSection, setRenamingSection] = useState(null);
  const [renameValue,     setRenameValue]     = useState('');

  // Which path was chosen at start (determines where 'name' step leads)
  const [targetMethod, setTargetMethod] = useState('manual');

  // pick-default step — which trade pod is open, which template is expanded, which section open
  const [openTradePod,        setOpenTradePod]        = useState(null);
  const [openTemplate,        setOpenTemplate]        = useState(null); // template id
  const [openPreviewSection,  setOpenPreviewSection]  = useState(null); // section key

  // AI preview — which section pod is expanded
  const [expandedPreviewSection, setExpandedPreviewSection] = useState(null);

  // Save/delete state
  const [saving,      setSaving]      = useState(false);
  const [deleting,    setDeleting]    = useState(false);
  const [confirmDel,  setConfirmDel]  = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [error,       setError]       = useState('');

  // AI generation state
  const [aiContext,    setAiContext]    = useState('');
  const [aiHourlyRate, setAiHourlyRate] = useState(10000);
  const [aiPhase,      setAiPhase]     = useState('idle'); // idle | analyzing | questions | generating | preview | error
  const [aiQuestions,  setAiQuestions] = useState([]);
  const [aiAnswers,    setAiAnswers]   = useState({});
  const [aiResult,     setAiResult]    = useState(null);
  const [aiError,      setAiError]     = useState('');
  const [aiLoadingMsg, setAiLoadingMsg] = useState(0); // cycles 0-2 during generating

  // Computed grouped entries
  const grouped = groupEntriesBySections(entries, { section_names: sectionNamesCustom }, locale);

  // ─── Entry sheet handlers ───────────────────────────────────────────────────

  const openEntryNew  = (sectionKey) => { if (locked) { setLockedUpgradeOpen(true); return; } setEntrySheet({ section: sectionKey, entry: null }); };
  const openEntryEdit = (entry)      => { if (locked) { setLockedUpgradeOpen(true); return; } setEntrySheet({ section: entry.section || 'fo_munka', entry }); };

  const handleSaveEntry = (fields) => {
    if (entrySheet.entry) {
      setEntries(prev => prev.map(e => e.id === entrySheet.entry.id ? { ...e, ...fields } : e));
    } else {
      setEntries(prev => [...prev, { ...fields, id: `local-${Date.now()}`, section: entrySheet.section }]);
    }
    setEntrySheet(null);
  };

  const handleSaveEntryAndNext = (fields) => {
    setEntries(prev => [...prev, { ...fields, id: `local-${Date.now()}`, section: entrySheet.section }]);
    setEntrySheet({ section: entrySheet.section, entry: null });
  };

  const handleDeleteEntry = () => {
    setEntries(prev => prev.filter(e => e.id !== entrySheet?.entry?.id));
    setEntrySheet(null);
  };

  // ─── Template save / delete ─────────────────────────────────────────────────

  const handleSave = async () => {
    if (locked) { setLockedUpgradeOpen(true); return; }
    if (!name.trim()) { setError(t('formNameRequired')); return; }
    setSaving(true); setError('');
    try {
      await onSave({
        name: name.trim(),
        trade: trade.trim() || 'általános',
        section_names: Object.keys(sectionNamesCustom).length ? sectionNamesCustom : null,
        entries,
      }, template?.id, isApprove);
      onClose();
    } catch (e) { setError(e.message || t('formNameRequired')); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try { await onDelete(template.id); onClose(); }
    catch (e) { setError(e.message); setDeleting(false); }
  };

  const handleDuplicate = async () => {
    if (locked) { setLockedUpgradeOpen(true); return; }
    setDuplicating(true);
    try { await onDuplicate(template); }
    catch {}
    setDuplicating(false);
  };

  // ─── Section rename ─────────────────────────────────────────────────────────

  const startRename = (key, currentName) => { setRenamingSection(key); setRenameValue(currentName); };
  const commitRename = () => {
    if (renamingSection && renameValue.trim()) {
      setSectionNamesCustom(prev => ({ ...prev, [renamingSection]: renameValue.trim() }));
    }
    setRenamingSection(null); setRenameValue('');
  };

  // ─── Entry sheet override — renders on top ──────────────────────────────────

  if (entrySheet !== null) {
    return (
      <EntrySheet
        initial={entrySheet.entry}
        defaultSection={entrySheet.section}
        onSave={handleSaveEntry}
        onSaveAndNext={!entrySheet.entry ? handleSaveEntryAndNext : undefined}
        onDelete={entrySheet.entry ? handleDeleteEntry : undefined}
        onClose={() => setEntrySheet(null)}
        t={t}
      />
    );
  }

  // ─── STEP: start ────────────────────────────────────────────────────────────

  if (step === 'start') {
    const startCard = (icon, accent, title, desc, onClick) => (
      <button type="button" onClick={onClick}
        style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '20px', borderRadius: 22, border: '1.5px solid #E8E5DF', background: '#fff', cursor: 'pointer', textAlign: 'left', boxShadow: '0 6px 20px -8px rgba(0,0,0,0.25)', width: '100%' }}>
        <div style={{ width: 52, height: 52, borderRadius: 26, background: accent, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {icon}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#0E1116' }}>{title}</div>
          <div style={{ fontSize: 13, color: '#5A5F68', marginTop: 3, lineHeight: 1.4 }}>{desc}</div>
        </div>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
      </button>
    );

    return (
      <Sheet onClose={onClose} ariaLabel={t('stepNewTitle')} maxHeight="96svh" zIndex={401} gap={14}>
        <StepHeader title={t('stepNewTitle')} hasBack={false} onBack={goBack} onClose={onClose} />

        {/* Option 1: Empty — manual */}
        {startCard(
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 8v8M8 12h8"/></svg>,
          HEADER_BG,
          t('startEmpty'),
          t('startEmptyDesc'),
          () => { setTargetMethod('manual'); goTo('name'); }
        )}

        {/* Option 2: Empty — AI fills */}
        {startCard(
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2l1.6 4.8H18l-3.6 2.8 1.4 4.4L12 11.6 8.2 14l1.4-4.4L6 6.8h4.4z"/><circle cx="12" cy="20" r="1.5" fill="#fff" stroke="none"/></svg>,
          '#1E3A5F',
          t('startAi'),
          t('startAiDesc'),
          () => { setTargetMethod('ai'); goTo('name'); }
        )}

        {/* Option 3: From platform default */}
        {platform.length > 0 && startCard(
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>,
          '#C4860A',
          t('startFromDefault'),
          t('startFromDefaultDesc'),
          () => { setTargetMethod('manual'); goTo('pick-default'); }
        )}
      </Sheet>
    );
  }

  // ─── STEP: pick-default ─────────────────────────────────────────────────────

  if (step === 'pick-default') {
    const groups = {};
    for (const tmpl of platform) {
      const key = tmpl.trade_key || tmpl.trade;
      if (!groups[key]) groups[key] = { label: tmpl.trade, items: [] };
      groups[key].items.push(tmpl);
    }
    const orderedTrades = [
      ...TRADE_ORDER.filter(k => groups[k]),
      ...Object.keys(groups).filter(k => !TRADE_ORDER.includes(k)).sort(),
    ];

    const pickTemplate = (tmpl) => {
      setName(tmpl.name);
      setTrade(tmpl.trade_key || tmpl.trade);
      setEntries([...(tmpl.template_entries || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)));
      goTo('name');
    };

    return (
      <>
        {/* Backdrop */}
        <div onClick={onClose} aria-hidden="true"
          style={{ position: 'fixed', inset: 0, zIndex: 400,
            background: 'rgba(13,15,19,.45)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }} />
        {/* Panel — explicit height:95dvh so flex:1 scroll child gets a concrete size */}
        <div role="dialog" aria-modal="true" aria-label={t('pickDefaultTitle')}
          style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 401,
            height: '96svh', display: 'flex', flexDirection: 'column',
            background: 'var(--m-sheet, #F5F5F5)',
            borderRadius: 'var(--m-r-sheet, 32px 32px 0 0)' }}>
          {/* Handle */}
          <div style={{ flexShrink: 0, padding: '10px 0 0', display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: 44, height: 5, borderRadius: 3, background: '#D5D2C8' }} />
          </div>
          {/* Sticky header */}
          <div style={{ flexShrink: 0, padding: '8px 16px 12px' }}>
            <StepHeader title={t('pickDefaultTitle')} hasBack onBack={goBack} onClose={onClose} />
          </div>
          {/* Scrollable body */}
          <div className="scroll-y-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto',
            padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {orderedTrades.map(key => {
            const tc     = TRADE_COLOR[key] || TRADE_COLOR['általános'];
            const isOpen = openTradePod === key;
            return (
              <div key={key} style={{ borderRadius: 20, boxShadow: '0 4px 16px rgba(0,0,0,0.22)', overflow: 'hidden', flexShrink: 0 }}>
                {/* Pod header */}
                <button type="button"
                  onClick={() => { setOpenTradePod(isOpen ? null : key); setOpenTemplate(null); }}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', height: 56,
                    background: tc.bg, border: 0, cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ flex: 1, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, color: '#fff', letterSpacing: '-0.02em' }}>
                    {groups[key].label}
                  </span>
                  <span style={{ height: 22, padding: '0 9px', borderRadius: 11, background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                    {groups[key].items.length}
                  </span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                    style={{ color: 'rgba(255,255,255,0.7)', transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                    <path d="M9 18l6-6-6-6"/>
                  </svg>
                </button>

                {/* Pod body — template rows */}
                {isOpen && (
                  <div style={{ background: '#F7F5EF' }}>
                    {groups[key].items.map((tmpl, idx) => {
                      const sortedEntries = [...(tmpl.template_entries || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
                      const nEntries      = sortedEntries.length;
                      const isExpanded    = openTemplate === tmpl.id;
                      return (
                        <div key={tmpl.id} style={{
                          borderTop: isExpanded ? 'none' : (idx > 0 ? '1px solid rgba(0,0,0,0.07)' : 'none'),
                          ...(isExpanded ? {
                            margin: '6px 8px',
                            borderRadius: 16,
                            background: '#fff',
                            boxShadow: `0 0 0 2px ${tc.bg}, 0 4px 16px -6px rgba(0,0,0,0.18)`,
                            overflow: 'hidden',
                          } : {}),
                        }}>
                          {/* Template row header — tap to expand */}
                          <button type="button"
                            onClick={() => { setOpenTemplate(isExpanded ? null : tmpl.id); setOpenPreviewSection(null); }}
                            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 16px', width: '100%',
                              background: 'transparent', border: 0, cursor: 'pointer', textAlign: 'left' }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {tmpl.name}
                              </div>
                              {tmpl.description && (
                                <div style={{ fontSize: 12, color: '#8A8F97', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {tmpl.description}
                                </div>
                              )}
                            </div>
                            <span style={{ fontSize: 12, fontWeight: 700, color: isExpanded ? tc.bg : '#8A8F97', flexShrink: 0, whiteSpace: 'nowrap' }}>
                              {nEntries} {t('aiPreviewItemsShort')}
                            </span>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={isExpanded ? tc.bg : '#C0BDB8'} strokeWidth="2.4" strokeLinecap="round"
                              style={{ transform: isExpanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                              <path d="M9 18l6-6-6-6"/>
                            </svg>
                          </button>

                          {/* Expanded: section pods + use button */}
                          {isExpanded && (() => {
                            const sectionGroups = groupEntriesBySections(sortedEntries, tmpl, locale)
                              .filter(sg => sg.entries.length > 0);
                            return (
                              <div style={{ background: '#F5F4F0', borderTop: '1px solid rgba(0,0,0,0.06)',
                                padding: '10px 12px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {sectionGroups.length === 0 && (
                                  <div style={{ padding: '10px', fontSize: 13, color: '#8A8F97' }}>
                                    {t('aiPreviewEmpty')}
                                  </div>
                                )}
                                {sectionGroups.map((sg) => {
                                  const secDef  = TEMPLATE_SECTIONS.find(s => s.key === sg.key);
                                  const color   = secDef?.color ?? '#888';
                                  const isSecOpen = openPreviewSection === sg.key;
                                  return (
                                    <div key={sg.key} style={{ borderRadius: 12, overflow: 'hidden',
                                      boxShadow: '0 1px 4px rgba(0,0,0,0.1)', flexShrink: 0 }}>
                                      {/* Section pod header */}
                                      <button type="button"
                                        onClick={() => setOpenPreviewSection(prev => prev === sg.key ? null : sg.key)}
                                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8,
                                          padding: '0 12px', height: 42,
                                          background: sectionTint(color, 0.09),
                                          border: 0, cursor: 'pointer', textAlign: 'left' }}>
                                        <span style={{ flex: 1, fontSize: 12, fontWeight: 700, color: '#0E1116' }}>{sg.name}</span>
                                        <span style={{ height: 18, padding: '0 7px', borderRadius: 9,
                                          background: sectionTint(color, 0.15), color: color,
                                          fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                                          {sg.entries.length}
                                        </span>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round"
                                          style={{ transform: isSecOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                                          <path d="M9 18l6-6-6-6"/>
                                        </svg>
                                      </button>
                                      {/* Section pod body */}
                                      {isSecOpen && (
                                        <div style={{ background: '#fff' }}>
                                          {sg.entries.map((entry, ei) => {
                                            const ec = ENTRY_TYPE_COLOR[entry.entry_type] || ENTRY_TYPE_COLOR.other;
                                            return (
                                              <div key={entry.id ?? ei} style={{ display: 'flex', alignItems: 'center', gap: 8,
                                                padding: '8px 12px',
                                                borderTop: ei === 0 ? `1px solid ${sectionTint(color, 0.15)}` : '1px solid #F5F3EE' }}>
                                                <span style={{ height: 18, padding: '0 6px', borderRadius: 9, background: ec.bg, color: ec.fg,
                                                  fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                                                  {t(ENTRY_TYPE_TKEY[entry.entry_type] || 'entryTypeOther')}
                                                </span>
                                                <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: '#0E1116',
                                                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                  {entry.name}
                                                </span>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                                {/* Use as template button */}
                                <button type="button" onClick={() => pickTemplate(tmpl)}
                                  style={{ width: '100%', height: 48, borderRadius: 24, background: tc.bg, color: '#fff',
                                    border: 0, fontSize: 15, fontWeight: 700, cursor: 'pointer', letterSpacing: '-0.01em',
                                    marginTop: 8, marginBottom: 4, flexShrink: 0 }}>
                                  {t('useAsTemplateBtn')}
                                </button>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {/* Trailing spacer — keeps last pod clear of safe-area edge */}
          <div style={{ height: 'calc(20px + env(safe-area-inset-bottom))', flexShrink: 0 }} />
        </div>
        </div>
      </>
    );
  }

  // ─── STEP: name ─────────────────────────────────────────────────────────────

  if (step === 'name') {
    const activeTrade = TRADE_ORDER.includes(trade) ? trade : null;

    return (
      <Sheet onClose={onClose} ariaLabel={t('stepNameTitle')} maxHeight="94svh" zIndex={401} gap={16}
        footer={<PrimaryBtn onClick={() => goTo(targetMethod)} disabled={!name.trim() && targetMethod !== 'ai'}>{t('nextBtn')}</PrimaryBtn>}>
        <StepHeader title={t('stepNameTitle')} hasBack onBack={goBack} onClose={onClose} />

        {/* Template name */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formNameLabel')}</span>
          {name.trim().length < 12 && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 14px', borderRadius: 12, background: 'rgba(196,134,10,0.08)', borderLeft: '3px solid #C4860A' }}>
              <span style={{ width: 6, height: 6, borderRadius: 3, background: '#C4860A', flexShrink: 0, marginTop: 5 }} aria-hidden="true" />
              <span style={{ fontSize: 13, color: '#7A5500', lineHeight: 1.5 }}>
                {t('nameDescriptiveHint')}
              </span>
            </div>
          )}
          <input maxLength={LIMIT.name}
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={t('formNamePlaceholder')}
            style={FLD}
          />
        </label>

        {/* Trade picker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formTradeLabel')}</span>
          {/* Chip grid */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {TRADE_ORDER.map(key => {
              const tc = TRADE_COLOR[key];
              const isActive = activeTrade === key;
              return (
                <button key={key} type="button" onClick={() => setTrade(key)}
                  style={{ height: 40, padding: '0 16px', border: 0, borderRadius: 20, flexShrink: 0, background: isActive ? tc.bg : '#F1F1F3', color: isActive ? tc.fg : '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer', transition: 'background 0.15s' }}>
                  {TRADE_I18N_KEY[key] ? t(TRADE_I18N_KEY[key]) : key}
                </button>
              );
            })}
          </div>
          {/* Free-text input — shows localised label when a chip is active, raw text otherwise */}
          <input maxLength={LIMIT.name}
            value={TRADE_I18N_KEY[trade] ? t(TRADE_I18N_KEY[trade]) : trade}
            onChange={e => setTrade(e.target.value)}
            placeholder={t('formTradePlaceholder')}
            style={{ ...FLD, height: 46 }}
          />
        </div>
      </Sheet>
    );
  }

  // ─── STEP: ai ───────────────────────────────────────────────────────────────

  if (step === 'ai') {
    const LOADING_MSGS = [t('aiLoadingMsg1'), t('aiLoadingMsg2'), t('aiLoadingMsg3')];

    const handleAnalyze = async () => {
      if (!aiContext.trim()) return;
      setAiPhase('analyzing');
      setAiError('');
      try {
        const res = await apiFetch('/api/sablonok/ai-generate', { quiet: true,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ description: aiContext, work_type: trade || undefined, phase: 'analyze', locale, hourly_rate: aiHourlyRate }),
        });
        if (!res.ok) { const { error } = await res.json().catch(() => ({})); throw new Error(error || t('aiError')); }
        const data = await res.json();
        if (data.status === 'needs_clarification' && data.questions?.length) {
          setAiQuestions(data.questions);
          setAiAnswers({});
          setAiPhase('questions');
        } else {
          await handleGenerate({});
        }
      } catch (e) { setAiError(e.message || t('aiError')); setAiPhase('error'); }
    };

    const handleGenerate = async (overrideAnswers) => {
      const answers = overrideAnswers ?? aiAnswers;
      setAiPhase('generating');
      setAiError('');
      let msgTick = 0;
      const msgInterval = setInterval(() => { msgTick = (msgTick + 1) % 3; setAiLoadingMsg(msgTick); }, 3000);
      try {
        const res = await apiFetch('/api/sablonok/ai-generate', { quiet: true,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ description: aiContext, work_type: trade || undefined, phase: 'generate', answers, locale, hourly_rate: aiHourlyRate }),
        });
        if (!res.ok) { const { error } = await res.json().catch(() => ({})); throw new Error(error || t('aiError')); }
        const data = await res.json();
        setAiResult(data);
        setAiPhase('preview');
      } catch (e) { setAiError(e.message || t('aiError')); setAiPhase('error'); }
      finally { clearInterval(msgInterval); }
    };

    const handleUseResult = () => {
      if (!aiResult) return;
      const SK = ['bontas','terulet_elokezes','aljzat_elokezes','fo_munka','takaritas','befejezas'];
      const newEntries = SK.flatMap((k, si) =>
        (aiResult.sections[k] ?? []).map((entry, ei) => ({
          ...entry,
          id:         `local-${si}-${ei}-${Date.now()}`,
          section:    k,
          sort_order: si * 100 + ei,
        }))
      );
      setEntries(newEntries);
      if (!name.trim() && aiResult.template_name) setName(aiResult.template_name);
      goTo('manual');
    };

    // ── idle / input ──
    if (aiPhase === 'idle' || aiPhase === 'error') {
      return (
        <Sheet onClose={onClose} ariaLabel={t('stepAiTitle')} maxHeight="94svh" zIndex={401} gap={16}
          footer={<PrimaryBtn onClick={handleAnalyze} disabled={!aiContext.trim()}>{t('aiAnalyzeBtn')}</PrimaryBtn>}>
          <StepHeader title={t('stepAiTitle')} hasBack onBack={goBack} onClose={onClose} />

          <div style={{ background: '#EEF2FF', borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 20, flexShrink: 0 }}>✦</span>
            <p style={{ margin: 0, fontSize: 14, color: '#1E3A5F', lineHeight: 1.5 }}>{t('methodAiDesc')}</p>
          </div>

          <div style={{ background: '#F7F5EF', borderRadius: 16, padding: '14px 16px' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#8A8F97', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>{t('stepNameTitle')}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0E1116' }}>{name}</div>
            {trade && <div style={{ fontSize: 13, color: '#5A5F68', marginTop: 2 }}>{trade}</div>}
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('aiDescriptionLabel')}</span>
            <textarea maxLength={LIMIT.prompt}
              value={aiContext}
              onChange={e => setAiContext(e.target.value)}
              placeholder={t('aiDescriptionPlaceholder')}
              rows={4}
              style={{ ...FLD, height: 'auto', padding: '14px 16px', resize: 'none', lineHeight: 1.5, fontSize: 14 }}
            />
          </label>

          {/* Hourly rate reference */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#F7F5EF', borderRadius: 14, padding: '10px 14px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', marginBottom: 2 }}>{t('aiHourlyRateLabel')}</div>
              <div style={{ fontSize: 11, color: '#8A8F97', lineHeight: 1.4 }}>{t('aiHourlyRateHint')}</div>
            </div>
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <input
                type="text"
                inputMode="numeric"
                value={aiHourlyRate}
                onFocus={e => e.target.select()}
                onChange={e => {
                  const raw = e.target.value.replace(/\D/g, '');
                  setAiHourlyRate(raw === '' ? '' : Number(raw));
                }}
                onBlur={e => {
                  const v = parseInt(e.target.value) || 10000;
                  setAiHourlyRate(Math.max(1000, v));
                }}
                style={{ width: 110, height: 40, borderRadius: 10, border: '1.5px solid #D5D2C8', background: '#fff', fontSize: 15, fontWeight: 700, color: '#0E1116', paddingLeft: 10, paddingRight: 34, outline: 'none', fontFamily: 'inherit' }}
              />
              <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>Ft/h</span>
            </div>
          </div>

          {aiPhase === 'error' && (
            <div style={{ background: '#FDECEC', borderRadius: 12, padding: '12px 14px', fontSize: 13, fontWeight: 600, color: '#B71C1C' }}>{aiError}</div>
          )}
        </Sheet>
      );
    }

    // ── analyzing / generating — loading ──
    if (aiPhase === 'analyzing' || aiPhase === 'generating') {
      return (
        <Sheet onClose={onClose} ariaLabel={t('stepAiTitle')} maxHeight="94svh" zIndex={401} gap={16}>
          <StepHeader title={t('stepAiTitle')} hasBack={false} onClose={onClose} />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 16px 24px', gap: 20, textAlign: 'center' }}>
            <div style={{ width: 72, height: 72, borderRadius: 36, background: '#EEF2FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                <circle cx="16" cy="16" r="12" stroke="#3B5BDB" strokeWidth="2.5" strokeDasharray="60 20"
                  style={{ transformOrigin: '50% 50%', animation: 'spin 1.2s linear infinite' }} />
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#0E1116', marginBottom: 6 }}>
                {aiPhase === 'analyzing' ? t('aiAnalyzing') : LOADING_MSGS[aiLoadingMsg]}
              </div>
              {aiPhase === 'generating' && (
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 8 }}>
                  {[0,1,2].map(i => (
                    <div key={i} style={{ width: 8, height: 8, borderRadius: 4, background: i === aiLoadingMsg ? '#3B5BDB' : '#D0D5DD', transition: 'background 0.3s' }} />
                  ))}
                </div>
              )}
            </div>
            <div style={{ background: '#FFF8E6', borderRadius: 14, padding: '12px 16px', display: 'flex', gap: 10, alignItems: 'flex-start', textAlign: 'left' }}>
              <span style={{ fontSize: 16, flexShrink: 0 }}>⚠</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#7A5500', lineHeight: 1.5 }}>{t('aiLoadingWarning')}</span>
            </div>
          </div>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </Sheet>
      );
    }

    // ── questions ──
    if (aiPhase === 'questions') {
      const allAnswered = aiQuestions.every(q => aiAnswers[q.key] !== undefined);
      return (
        <Sheet onClose={onClose} ariaLabel={t('stepAiTitle')} maxHeight="94svh" zIndex={401} gap={16}
          footer={<PrimaryBtn onClick={() => handleGenerate(aiAnswers)} disabled={!allAnswered}>{t('aiContinueBtn')}</PrimaryBtn>}>
          <StepHeader title={t('stepAiTitle')} hasBack onBack={() => setAiPhase('idle')} onClose={onClose} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: '#0E1116' }}>{t('aiQuestionsTitle')}</div>
            <p style={{ margin: 0, fontSize: 14, color: '#5A5F68', lineHeight: 1.5 }}>{t('aiQuestionsSubtitle')}</p>
          </div>

          {aiQuestions.map(q => (
            <div key={q.key} style={{ background: '#F7F5EF', borderRadius: 16, padding: '16px' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#0E1116', marginBottom: 12 }}>
                {q.text && q.text.includes(' ') ? q.text : q.text.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(q.options?.length ? q.options : [t('aiYes'), t('aiNo')]).slice(0, 5).map(opt => {
                  const selected = aiAnswers[q.key] === opt;
                  return (
                    <button key={opt} type="button"
                      onClick={() => setAiAnswers(prev => ({ ...prev, [q.key]: opt }))}
                      style={{ padding: '10px 18px', borderRadius: 22, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700,
                        background: selected ? '#0E1116' : '#fff', color: selected ? '#fff' : '#0E1116',
                        boxShadow: selected ? 'none' : '0 1px 3px rgba(0,0,0,0.12)', transition: 'all 0.15s' }}>
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </Sheet>
      );
    }

    // ── preview ──
    if (aiPhase === 'preview' && aiResult) {
      const SK = ['bontas','terulet_elokezes','aljzat_elokezes','fo_munka','takaritas','befejezas'];
      const SEC_COLORS = Object.fromEntries(TEMPLATE_SECTIONS.map(s => [s.key, s.color]));
      const SECTION_LABELS = { bontas: t('sectionBontas'), terulet_elokezes: t('sectionTeruletElokezes'),
        aljzat_elokezes: t('sectionAljzatElokezes'), fo_munka: t('sectionFoMunka'),
        takaritas: t('sectionTakaritas'), befejezas: t('sectionBefejezas') };
      const TYPE_LABELS = { labor: t('typeLabour'), labour: t('typeLabour'), material: t('typeMaterial'), other: t('typeOther') };
      const totalItems = SK.reduce((s, k) => s + (aiResult.sections[k]?.length ?? 0), 0);
      const nonEmpty   = SK.filter(k => (aiResult.sections[k]?.length ?? 0) > 0);

      return (
        <Sheet onClose={onClose} ariaLabel={t('stepAiTitle')} maxHeight="96svh" zIndex={401} gap={12}
          footer={
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => { setAiPhase('idle'); setAiResult(null); setExpandedPreviewSection(null); }}
                style={{ flex: 1, height: 52, borderRadius: 14, border: '2px solid #E5E7EB', background: '#fff',
                  fontSize: 15, fontWeight: 700, color: '#0E1116', cursor: 'pointer' }}>
                {t('aiRetryBtn')}
              </button>
              <button type="button" onClick={handleUseResult}
                style={{ flex: 1, height: 52, borderRadius: 14, border: 0, background: HEADER_BG,
                  fontSize: 15, fontWeight: 700, color: '#fff', cursor: 'pointer' }}>
                {t('aiUseBtn')}
              </button>
            </div>
          }>
          <StepHeader title={t('stepAiTitle')} hasBack={false} onClose={onClose} />

          {/* flexShrink:0 wrapper prevents flex compression — forces the scroll area to actually scroll */}
          <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>

            {/* Draft info banner */}
            <div style={{ background: '#F0FDF4', borderRadius: 14, padding: '12px 14px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <div style={{ width: 28, height: 28, borderRadius: 14, background: '#16A34A', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#15803D', marginBottom: 2 }}>{t('aiPreviewTitle')}</div>
                <div style={{ fontSize: 13, color: '#166534', lineHeight: 1.5 }}>{t('aiPreviewDraftInfo')}</div>
              </div>
            </div>

            {/* Summary line */}
            <div style={{ fontSize: 13, color: '#5A5F68', textAlign: 'center' }}>
              {nonEmpty.length} {t('aiPreviewSections')} · {totalItems} {t('aiPreviewItems')}
            </div>

            {/* Section pods */}
            {SK.map(k => {
              const items  = aiResult.sections[k] ?? [];
              const color  = SEC_COLORS[k];
              const isOpen = expandedPreviewSection === k;
              if (items.length === 0) return null;
              return (
                <div key={k} style={{ borderRadius: 18, overflow: 'hidden', boxShadow: '0 2px 10px -4px rgba(0,0,0,0.3)' }}>
                  {/* Pod header */}
                  <button type="button" onClick={() => setExpandedPreviewSection(isOpen ? null : k)}
                    style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px',
                      background: color, border: 0, cursor: 'pointer', textAlign: 'left' }}>
                    <span style={{ flex: 1, fontSize: 14, fontWeight: 800, color: '#fff' }}>{SECTION_LABELS[k]}</span>
                    <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: 'rgba(255,255,255,0.18)', color: '#fff',
                      fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>{items.length}</span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" strokeLinecap="round"
                      style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                      <polyline points="6 9 12 15 18 9"/>
                    </svg>
                  </button>
                  {/* Pod body */}
                  {isOpen && (
                    <div style={{ background: '#fff' }}>
                      {items.map((entry, i) => {
                        const hasPrice = entry.suggested_price_huf != null;
                        const hasQty   = entry.qty_rate != null && entry.unit;
                        const sum      = hasPrice && hasQty ? Math.round(entry.qty_rate * entry.suggested_price_huf) : null;
                        return (
                          <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 16px',
                            borderTop: i > 0 ? '1px solid #F0F0F0' : 'none' }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {entry.name}
                              </div>
                              {entry.pricing_product_name && (
                                <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {entry.pricing_product_name}
                                </div>
                              )}
                              <div style={{ display: 'flex', gap: 5, marginTop: 4, alignItems: 'center' }}>
                                <span style={{ height: 18, padding: '0 7px', borderRadius: 9, background: '#F1F1F3', fontSize: 11, fontWeight: 700, color: '#5A5F68', display: 'inline-flex', alignItems: 'center' }}>
                                  {TYPE_LABELS[entry.entry_type] ?? entry.entry_type}
                                </span>
                                {hasQty && (
                                  <span style={{ fontSize: 11, fontWeight: 600, color: '#9CA3AF' }}>
                                    {entry.qty_rate} {entry.unit}
                                  </span>
                                )}
                              </div>
                            </div>
                            {hasPrice && (
                              <div style={{ flexShrink: 0, textAlign: 'right' }}>
                                <div style={{ fontSize: 13, fontWeight: 700, color: '#0E1116', whiteSpace: 'nowrap' }}>
                                  {Number(entry.suggested_price_huf).toLocaleString('hu-HU')} Ft/{entry.unit ?? 'db'}
                                </div>
                                {sum != null && (
                                  <div style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68', whiteSpace: 'nowrap', marginTop: 2 }}>
                                    {t('formEntryTotal')}: {sum.toLocaleString('hu-HU')} Ft
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Sheet>
      );
    }

    return null;
  }

  // ─── STEP: manual — section pods editor ─────────────────────────────────────

  const totalEntries = entries.length;

  const deleteBtn = (
    <button type="button" onClick={() => setConfirmDel(true)} aria-label={isApprove ? t('suggestionDeleteBtn') : t('formDeleteTemplateBtn')}
      style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#7F1D1D', color: '#fff',
        display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>
      </svg>
    </button>
  );

  const saveBtn = (canSave) => (
    <button type="button" onClick={handleSave} disabled={saving || !canSave}
      style={{ flex: 8, height: 60, border: 0, borderRadius: 30,
        background: (saving || !canSave) ? '#B9B5AA' : '#1E293B',
        color: '#fff', fontSize: 17, fontWeight: 700,
        cursor: (saving || !canSave) ? 'default' : 'pointer' }}>
      {saving ? t('formSaving') : isApprove ? t('approveBtn') : t('formSaveTemplateBtn')}
    </button>
  );

  const manualFooter = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {error && (
        <div style={{ background: '#FDECEC', borderRadius: 12, padding: '10px 14px', fontSize: 13, fontWeight: 600, color: '#B71C1C' }}>{error}</div>
      )}
      {mode === 'edit' ? (
        /* Edit: Delete | Save | Duplicate  2:8:2 */
        <div style={{ display: 'flex', gap: 8 }}>
          {deleteBtn}
          {saveBtn(isDirty && !!name.trim())}
          {onDuplicate && (
            <button type="button" onClick={handleDuplicate} disabled={duplicating} aria-label={t('duplicateBtn')}
              style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#E8E5DF', color: '#15181E',
                display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: duplicating ? 'default' : 'pointer',
                opacity: duplicating ? 0.5 : 1, flexShrink: 0 }}>
              {duplicating ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"
                  style={{ animation: 'spin 1s linear infinite' }} aria-hidden="true">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                </svg>
              )}
            </button>
          )}
        </div>
      ) : isApprove ? (
        /* Approve: Delete | Save  2:10 */
        <div style={{ display: 'flex', gap: 8 }}>
          {deleteBtn}
          {saveBtn(!!name.trim())}
        </div>
      ) : (
        /* Create: handled in start/name steps */
        <PrimaryBtn onClick={handleSave} disabled={saving || !name.trim()}>
          {saving ? t('formSaving') : t('formSaveTemplateBtn')}
        </PrimaryBtn>
      )}
    </div>
  );

  return (
    <>
    {lockedUpgradeOpen && (
      <Sheet isOpen onClose={() => setLockedUpgradeOpen(false)} title={t('addTmplUpgradeTitle')} zIndex={403}>
        <p style={{ margin: '0 0 16px', fontSize: 14, color: '#5A5F68', lineHeight: 1.6 }}>{t('addTmplUpgradeBody')}</p>
        <a
          href={isDemoMode ? '/demo/elofizetes' : '/elofizetes'}
          onClick={() => setLockedUpgradeOpen(false)}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 60, borderRadius: 30, background: 'var(--m-ink, #0E1116)', color: '#fff', fontSize: 15, fontWeight: 800, textDecoration: 'none' }}
        >
          {t('addTmplUpgradeCta')}
        </a>
      </Sheet>
    )}
    {confirmDel && (
      <Sheet
        onClose={() => setConfirmDel(false)}
        title={t('formDeleteTemplateBtn')}
        maxHeight="auto"
        zIndex={402}
        footer={
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setConfirmDel(false)} aria-label={t('closeBtn')}
              style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#F1F1F3', color: '#0E1116',
                display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
            <button type="button" onClick={handleDelete} disabled={deleting}
              style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#7F1D1D', color: '#fff',
                fontSize: 17, fontWeight: 700, cursor: deleting ? 'default' : 'pointer', opacity: deleting ? 0.6 : 1 }}>
              {deleting ? '…' : t('formDeleteTemplateBtn')}
            </button>
          </div>
        }
      >
        <p style={{ margin: 0, fontSize: 14, color: '#5A5F68', lineHeight: 1.6 }}>
          {t('formDeleteConfirm')}
        </p>
      </Sheet>
    )}
    <Sheet
      onClose={onClose}
      ariaLabel={mode === 'edit' ? t('formEditTitle') : t('formCreateTitle')}
      maxHeight="96svh"
      zIndex={401}
      gap={0}
      footer={manualFooter}
    >
      {/* Header area */}
      <div style={{ paddingTop: 25, paddingBottom: 14 }}>
        {/* Row 1 — title + close */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          {mode === 'create' && (
            <button type="button" onClick={goBack}
              style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
          )}
          <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116', flex: 1, minWidth: 0, lineHeight: 1.25 }}>
            {name || (mode === 'edit' ? t('formEditTitle') : t('formCreateTitle'))}
          </div>
          <button type="button" onClick={onClose}
            style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
        </div>
        {/* Locked read-only banner */}
        {locked && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, padding: '8px 12px', borderRadius: 12, background: '#FFF3CD' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#92610A" aria-hidden="true"><path d="M17 11H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM12 17a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5-6V9a5 5 0 0 0-10 0v2H5V9a7 7 0 1 1 14 0v2h-2z"/></svg>
            <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: '#92610A', lineHeight: 1.4 }}>{t('lockedReadOnly')}</span>
          </div>
        )}
        {/* Row 2 — trade chip + items chip */}
        <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
          {trade && (
            <span style={{ height: 22, padding: '0 10px', borderRadius: 11, background: (TRADE_COLOR[trade] || TRADE_COLOR['általános']).bg, color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
              {TRADE_I18N_KEY[trade] ? t(TRADE_I18N_KEY[trade]) : trade}
            </span>
          )}
          <span style={{ height: 22, padding: '0 10px', borderRadius: 11, background: '#F1F1F3', color: '#5A5F68', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
            {t('sectionEntries', { count: totalEntries })}
          </span>
        </div>
      </div>

      {/* Approve mode: flat list with section chips */}
      {isApprove && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ background: '#fff', borderRadius: 20, overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.12)' }}>
            {[...entries].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((entry, idx) => {
              const m       = TYPE_META_FORM[entry.entry_type] || TYPE_META_FORM.other;
              const typeKey = entry.entry_type === 'labour' ? 'typeLabour' : entry.entry_type === 'material' ? 'typeMaterial' : 'typeOther';
              const sec     = TEMPLATE_SECTIONS.find(s => s.key === (entry.section || 'fo_munka'));
              const hasPrice = entry.suggested_price_huf != null;
              return (
                <button key={entry.id || idx} type="button" onClick={() => openEntryEdit(entry)}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', width: '100%',
                    background: 'transparent', border: 0, borderTop: idx > 0 ? '1px solid #F1F0ED' : 'none',
                    cursor: 'pointer', textAlign: 'left' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 5 }}>
                      {entry.name}
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: m.bg, color: m.fg, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                        {t(typeKey)}
                      </span>
                      {sec && (
                        <span style={{ height: 20, padding: '0 8px', borderRadius: 10, background: `${sec.color}22`, color: sec.color, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                          {getSectionName({ section_names: {} }, entry.section || 'fo_munka', locale)}
                        </span>
                      )}
                    </div>
                  </div>
                  {hasPrice && (
                    <div style={{ flexShrink: 0, textAlign: 'right' }}>
                      <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 13, color: '#0E1116', whiteSpace: 'nowrap' }}>
                        {Number(entry.suggested_price_huf).toLocaleString('hu-HU')} Ft
                      </div>
                      <div style={{ fontSize: 11, color: '#8A8F97' }}>/ {entry.unit ?? 'db'}</div>
                    </div>
                  )}
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                    <path d="M9 18l6-6-6-6"/>
                  </svg>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => openEntryNew('fo_munka')}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
              height: 56, width: '100%', marginTop: 10,
              border: '2px dashed rgba(0,0,0,0.18)', borderRadius: 20,
              background: 'transparent', cursor: 'pointer',
              color: '#5A5F68', fontSize: 15, fontWeight: 700 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            {t('addEntryInSection')}
          </button>
        </div>
      )}

      {/* Section pods — edit mode only */}
      {!isApprove && <div style={{ padding: '0 0 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {grouped.map(({ key, name: sectionDisplayName, entries: sectionEntries }) => {
          const sec      = TEMPLATE_SECTIONS.find(s => s.key === key);
          const isExp    = expandedSection === key;
          const isRename = renamingSection === key;

          return (
            <div key={key} style={{ borderRadius: isExp ? 20 : 20, overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.25)' }}>
              {/* Pod header */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => setExpandedSection(prev => prev === key ? null : key)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpandedSection(prev => prev === key ? null : key); } }}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', height: 56, background: sec.color, color: sec.fg, cursor: 'pointer', userSelect: 'none' }}
              >

                {/* Section name or inline rename input */}
                {isRename ? (
                  <input maxLength={LIMIT.name}
                    value={renameValue}
                    onChange={e => setRenameValue(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commitRename(); } }}
                    autoFocus
                    onClick={e => e.stopPropagation()}
                    placeholder={t('renameSectionPlaceholder')}
                    style={{ flex: 1, background: 'rgba(255,255,255,0.18)', border: 0, borderRadius: 8, color: '#fff', fontSize: 15, fontWeight: 700, padding: '5px 10px', outline: 'none', fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                  />
                ) : (
                  <span style={{ flex: 1, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {sectionDisplayName}
                  </span>
                )}

                {/* Pencil icon — rename */}
                {!isRename && (
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); startRename(key, sectionDisplayName); }}
                    aria-label="Átnevezés"
                    style={{ width: 32, height: 32, border: 0, borderRadius: 16, background: 'rgba(255,255,255,0.14)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  </button>
                )}

                {/* Entry count chip */}
                {sectionEntries.length > 0 && (
                  <span style={{ height: 22, padding: '0 9px', borderRadius: 11, background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                    {sectionEntries.length}
                  </span>
                )}

                {/* Chevron */}
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                  style={{ transform: isExp ? 'rotate(90deg)' : 'rotate(0)', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                  <path d="M9 18l6-6-6-6"/>
                </svg>
              </div>

              {/* Expanded content */}
              {isExp && (
                <div style={{ background: '#F7F5EF' }}>
                  {sectionEntries.length === 0 && (
                    <p style={{ margin: 0, padding: '12px 16px', fontSize: 13, color: '#8A8F97' }}>
                      {t('noEntriesInSection')}
                    </p>
                  )}

                  {sectionEntries.map((entry, idx) => {
                    const m       = TYPE_META_FORM[entry.entry_type] || TYPE_META_FORM.other;
                    const typeKey = entry.entry_type === 'labour' ? 'typeLabour' : entry.entry_type === 'material' ? 'typeMaterial' : 'typeOther';
                    const hasPrice = entry.suggested_price_huf != null;
                    const hasQty   = entry.qty_rate != null && entry.unit;
                    return (
                      <button key={entry.id || idx} type="button" onClick={() => openEntryEdit(entry)}
                        style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 16px', width: '100%', background: 'transparent', border: 0, borderTop: idx > 0 ? '1px solid rgba(0,0,0,0.07)' : 'none', cursor: 'pointer', textAlign: 'left' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.name}</div>
                          <div style={{ display: 'flex', gap: 5, marginTop: 3, alignItems: 'center' }}>
                            <span style={{ height: 17, padding: '0 6px', borderRadius: 8, background: m.bg, color: m.fg, fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
                              {t(typeKey)}
                            </span>
                            {hasQty && (
                              <span style={{ fontSize: 11, color: '#8A8F97', fontWeight: 600 }}>{entry.qty_rate} {entry.unit}</span>
                            )}
                          </div>
                        </div>
                        {hasPrice && (
                          <div style={{ flexShrink: 0, textAlign: 'right' }}>
                            <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 14, color: '#0E1116', whiteSpace: 'nowrap' }}>
                              {Number(entry.suggested_price_huf).toLocaleString('hu-HU')} Ft/{entry.unit ?? 'db'}
                            </div>
                          </div>
                        )}
                      </button>
                    );
                  })}

                  {/* Add entry button */}
                  <button type="button" onClick={() => openEntryNew(key)}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 14px 12px', height: 48, border: '1.5px dashed rgba(0,0,0,0.18)', borderRadius: 14, background: 'transparent', color: '#5A5F68', fontSize: 14, fontWeight: 700, cursor: 'pointer', paddingLeft: 14, width: 'calc(100% - 28px)', boxSizing: 'border-box' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                    {t('addEntryInSection')}
                  </button>
                </div>
              )}
            </div>
          );
        })}

      </div>}
    </Sheet>
    </>
  );
}
