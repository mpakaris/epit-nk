'use client';

import { useState } from 'react';
import { useLocale } from 'next-intl';
import Modal, { ConfirmModal } from '@/components/Modal';
import { Plus, Copy, Wand2 } from 'lucide-react';
import UpgradePrompt from '@/components/UpgradePrompt';
import { TEMPLATE_SECTIONS, groupEntriesBySections } from '@/lib/templateSections';
import { AiTemplateModal } from '@/app/[locale]/sablonok/desktop/TemplateTools';
import { LIMIT } from '@/lib/textLimits';
import { TYPE_META_FORM, TRADE_LABEL_KEY } from '@/lib/templateStyles';
import { TRADE_ORDER, FLD } from './sablonShared';
import { EntryFormModal } from './EntryFormModal';

export function TemplateFormModal({ mode, template, platform, canUseAI, onSave, onDelete, onClose, onDuplicate, t }) {
  const locale = useLocale();
  const isApprove = mode === 'approve';
  const [title,       setTitle]       = useState(template?.name || '');
  const [trade,       setTrade]       = useState(template?.trade || 'általános');
  const [sectionNames, setSectionNames] = useState(template?.section_names || {});
  const [aiOpen,      setAiOpen]      = useState(false);
  const [aiLocked,    setAiLocked]    = useState(false);
  const [entries,     setEntries]     = useState(
    (template?.template_entries || [])
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(e => ({ ...e }))
  );
  const [entryModal,  setEntryModal]  = useState(null); // null | { section, entry }
  const [saving,      setSaving]      = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [confirmDel,  setConfirmDel]  = useState(false);
  const [error,       setError]       = useState('');

  const appendEntry = (fields) => setEntries(prev => [...prev, { ...fields, id: `local-${Date.now()}`, section: entryModal.section }]);

  const handleSaveEntry = async (fields) => {
    if (entryModal.entry) setEntries(prev => prev.map(e => e.id === entryModal.entry.id ? { ...e, ...fields } : e));
    else appendEntry(fields);
    setEntryModal(null);
  };

  const handleSaveEntryAndNext = async (fields) => appendEntry(fields);

  const handleDeleteEntry = async () => {
    setEntries(prev => prev.filter(e => e.id !== entryModal?.entry?.id));
  };

  const startFrom = (source) => {
    if (!source) return;
    setTrade(source.trade_key || source.trade || 'általános');
    setSectionNames(source.section_names || {});
    if (!title.trim()) setTitle(source.name);
    setEntries([...(source.template_entries || [])]
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((e, i) => ({ ...e, id: `local-${i}-${Date.now()}` })));
  };

  async function handleSaveTemplate() {
    if (!title.trim()) { setError(t('formNameRequired')); return; }
    setSaving(true); setError('');
    // Saved section by section, so the stored order matches what is shown
    const ordered = groupEntriesBySections(entries, null, locale).flatMap(s => s.entries);
    try {
      await onSave({
        name: title.trim(), trade: trade.trim() || 'általános',
        section_names: Object.keys(sectionNames).length ? sectionNames : null,
        entries: ordered,
      }, template?.id, isApprove);
      onClose();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }

  const grouped = groupEntriesBySections(entries, { section_names: sectionNames }, locale);

  const formTitle = mode === 'create' ? t('formCreateTitle') : t('formEditTitle');

  return (
    <>
      <Modal isOpen onClose={onClose} title={formTitle} maxWidth="540px">
        {error && (
          <div style={{ background: '#FDECEC', borderRadius: 10, padding: '10px 14px', fontSize: 14, fontWeight: 600, color: '#B71C1C', marginBottom: 14 }}>{error}</div>
        )}

        {/* Template name */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{t('formNameLabel')}</span>
          <input maxLength={LIMIT.name} autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder={t('formNamePlaceholder')} style={FLD} />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{t('formTradeLabel')}</span>
          <select className="dk-input" value={trade} onChange={e => setTrade(e.target.value)}>
            {!TRADE_LABEL_KEY[trade] && <option value={trade}>{trade}</option>}
            {TRADE_ORDER.map(key => <option key={key} value={key}>{t(TRADE_LABEL_KEY[key])}</option>)}
          </select>
        </label>

        {mode === 'create' && entries.length === 0 && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            <select className="dk-input" value="" aria-label={t('startFromDefault')} style={{ flex: 1, minWidth: 0 }}
              onChange={e => startFrom(platform.find(p => p.id === e.target.value))}>
              <option value="">{t('startFromDefault')}</option>
              {platform.map(p => <option key={p.id} value={p.id}>{p.trade} · {p.name}</option>)}
            </select>
            <button type="button" className="dk-btn dk-btn-l" onClick={() => (canUseAI ? setAiOpen(true) : setAiLocked(true))}>
              <Wand2 size={16} aria-hidden="true" /> {t('methodAi')}
            </button>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16, maxHeight: '45vh', overflowY: 'auto' }}>
          {grouped.map(section => {
            const color = TEMPLATE_SECTIONS.find(s => s.key === section.key)?.color;
            return (
              <div key={section.key} style={{ borderRadius: 14, background: '#F4F5F8', flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px' }}>
                  <span style={{ width: 10, height: 10, borderRadius: 5, background: color, flexShrink: 0 }} aria-hidden="true" />
                  <input maxLength={LIMIT.name} className="dk-input" aria-label={section.name} value={sectionNames[section.key] ?? section.name}
                    style={{ flex: 1, minWidth: 0, fontWeight: 700, background: 'transparent', boxShadow: 'none' }}
                    onChange={e => setSectionNames(prev => ({ ...prev, [section.key]: e.target.value }))}
                    onBlur={e => { if (!e.target.value.trim()) setSectionNames(({ [section.key]: _, ...rest }) => rest); }} />
                  <button type="button" className="dk-btn dk-btn-l" style={{ width: 44, padding: 0, justifyContent: 'center', flexShrink: 0 }}
                    onClick={() => setEntryModal({ section: section.key, entry: null })} aria-label={`${t('formCreateTitle')}: ${section.name}`}>
                    <Plus size={16} aria-hidden="true" />
                  </button>
                </div>
                {section.entries.map(e => {
                  const m = TYPE_META_FORM[e.entry_type] || TYPE_META_FORM.other;
                  return (
                    <button key={e.id} type="button" onClick={() => setEntryModal({ section: section.key, entry: e })}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', minHeight: 44, border: 0, borderTop: '1px solid #ECEAE4', background: '#fff', cursor: 'pointer', textAlign: 'left', width: '100%' }}>
                      <span style={{ width: 8, height: 8, borderRadius: 4, background: m.dark, flexShrink: 0 }} aria-hidden="true" />
                      <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {e.name}
                        {e.pricing_product_name && <span className="dk-m" style={{ marginLeft: 8 }}>{e.pricing_product_name}</span>}
                      </span>
                      {e.qty_rate && e.unit && <span className="dk-m" style={{ flexShrink: 0 }}>{e.qty_rate} {e.unit}</span>}
                      {e.suggested_price_huf != null && <b style={{ fontSize: 14, flexShrink: 0 }}>{Number(e.suggested_price_huf).toLocaleString('hu-HU')} Ft</b>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Save + Duplicate + Delete */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" onClick={handleSaveTemplate} disabled={saving || !title.trim()} className="dk-btn dk-btn-dark" style={{ width: '100%', opacity: title.trim() ? (saving ? 0.6 : 1) : 0.5 }}>
            {saving ? t('formSaving') : isApprove ? t('approveBtn') : t('formSaveBtn')}
          </button>
          {mode === 'edit' && onDuplicate && (
            <button type="button"
              onClick={async () => {
                setDuplicating(true);
                try { await onDuplicate(template); } catch {}
                setDuplicating(false);
              }}
              disabled={duplicating}
              className="dk-btn dk-btn-l"
              style={{ width: '100%', opacity: duplicating ? 0.6 : 1 }}
            >
              <Copy size={16} aria-hidden="true" />
              {duplicating ? '…' : t('duplicateBtn')}
            </button>
          )}
          {mode !== 'create' && (
            <button type="button" onClick={() => setConfirmDel(true)} className="dk-btn" style={{ background: '#FDECEC', color: '#B71C1C', width: '100%' }}>
              {isApprove ? t('suggestionDeleteBtn') : t('formDeleteTemplateBtn')}
            </button>
          )}
        </div>
      </Modal>

      {/* Nested entry editor modal */}
      {entryModal !== null && (
        <EntryFormModal
          initial={entryModal.entry}
          onSave={handleSaveEntry}
          onSaveAndNext={handleSaveEntryAndNext}
          onDelete={handleDeleteEntry}
          onClose={() => setEntryModal(null)}
          t={t}
        />
      )}

      {aiOpen && (
        <AiTemplateModal workType={trade} onClose={() => setAiOpen(false)}
          onResult={({ name, entries: generated }) => {
            setEntries(generated);
            if (!title.trim()) setTitle(name);
            setAiOpen(false);
          }} />
      )}
      <UpgradePrompt target="premium" isOpen={aiLocked} onClose={() => setAiLocked(false)} />

      {/* Delete template confirm */}
      <ConfirmModal
        isOpen={confirmDel}
        onClose={() => setConfirmDel(false)}
        onConfirm={async () => { await onDelete(template.id); onClose(); }}
        title={t('formDeleteTemplateBtn')}
        message={t('formDeleteConfirm')}
        confirmLabel={t('formDeleteEntry')}
      />
    </>
  );
}
