'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ExternalLink, Link2, Loader2, Mic, Wand2 } from 'lucide-react';
import Modal from '@/components/Modal';
import AudioRecorder from '@/components/AudioRecorder';
import { portalLink, portalPreviewLink } from '@/lib/portalLink';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

async function errorOf(res, fallback) {
  const { error } = await res.json().catch(() => ({}));
  return error || fallback;
}

const entryAmount = (e) => (e.quantity && e.unit_price ? Math.round(e.quantity * e.unit_price) : (e.flat_amount || 0));

/** AI items for one section, from typed or dictated text. */
export function AiEntriesModal({ quoteId, section, existing, onDone, onClose }) {
  const t = useTranslations('mobilePods');
  const [text, setText] = useState('');
  const [labourOnly, setLabourOnly] = useState(false);
  const [generated, setGenerated] = useState(null); // waiting for append or replace
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [micTrigger, setMicTrigger] = useState(0);

  const insert = async (entries, replace) => {
    setBusy(true); setError('');
    try {
      // New items first: a failure must not leave the section empty
      const results = await Promise.all(entries.map(e => apiFetch(`/api/quotes/${quoteId}/entries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quote_id: quoteId,
          section_id: section.id,
          entry_type: e.entry_type || 'other',
          work_description: e.work_description,
          quantity: e.quantity ?? null,
          unit: e.unit || null,
          unit_price: e.unit_price ?? null,
          amount_huf: entryAmount(e),
          notes: e.notes || null,
          pricing_product_id: e.pricing_product_id ?? null,
          pricing_product_name: e.pricing_product_name ?? null,
          pricing_product_url: e.pricing_product_url ?? null,
          pricing_product_image_url: e.pricing_product_image_url ?? null,
        }),
      })));
      const failed = results.find(r => !r.ok);
      if (failed) {
        await onDone();
        setError(await errorOf(failed, t('voiceGenError')));
        setGenerated(null); setBusy(false);
        return;
      }
      if (replace) {
        await Promise.all(existing.map(e => apiFetch(`/api/quotes/${quoteId}/entries/${e.id}`, { method: 'DELETE' })));
      }
      await onDone();
      onClose();
    } catch {
      setError(t('voiceGenError'));
      setBusy(false);
    }
  };

  const generate = async () => {
    setBusy(true); setError('');
    try {
      const res = await apiFetch(`/api/quotes/${quoteId}/sections/${section.id}/generate-entries`, { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: text.trim(), labourOnly }),
      });
      if (!res.ok) { setError(await errorOf(res, t('voiceGenError'))); setBusy(false); return; }
      const { entries } = await res.json();
      const valid = (entries || []).filter(e => e.work_description?.trim());
      if (!valid.length) { setError(t('dictateNoEntries')); setBusy(false); return; }
      if (existing.length) { setGenerated(valid); setBusy(false); return; }
      await insert(valid, false);
    } catch {
      setError(t('voiceGenError'));
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={busy ? undefined : onClose} title={`${t('aiItemsTitle')} · ${section.name}`} maxWidth="520px">
      {generated ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <b>{t('dictateGenerated', { count: generated.length })}</b>
          <span className="dk-m">{t('templateExistingItems', { count: existing.length })}</span>
          {error && <span className="dk-error" role="alert">{error}</span>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={onClose}>{t('templateCancel')}</button>
            <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={() => insert(generated, true)}>{t('templateReplace')}</button>
            <button type="button" className="dk-btn dk-btn-dark" disabled={busy} onClick={() => insert(generated, false)}>
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />} {t('templateAppend')}
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="dk-m">{t('aiDescriptionHint')}</span>
          <textarea maxLength={LIMIT.prompt} className="dk-input" autoFocus value={text} disabled={busy} onChange={e => setText(e.target.value)}
            placeholder={t('aiDescriptionPlaceholder')} style={{ height: 140, padding: '12px 14px', resize: 'vertical' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={() => setMicTrigger(n => n + 1)}>
              <Mic size={16} aria-hidden="true" /> {t('roomDictate')}
            </button>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
              <input type="checkbox" checked={labourOnly} disabled={busy} onChange={e => setLabourOnly(e.target.checked)} />
              {t('labourOnlyLabel')}
            </label>
          </div>
          <AudioRecorder hideTriggerButton externalTrigger={micTrigger} onError={setError}
            onTranscript={spoken => setText(prev => (prev ? `${prev} ${spoken}` : spoken))} />
          <span className="dk-m">{t('aiDisclaimer')}</span>
          {error && <span className="dk-error" role="alert">{error}</span>}
          <button type="button" className="dk-btn dk-btn-dark" disabled={busy || !text.trim()} onClick={generate} style={{ justifyContent: 'center' }}>
            {busy ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" /> {t('roomGeneratingHint')}</> : <><Wand2 size={16} aria-hidden="true" /> {t('aiItemsGenerate')}</>}
          </button>
        </div>
      )}
    </Modal>
  );
}

/** Applies a saved or default template to one section. */
export function TemplateModal({ quoteId, section, existingCount, onDone, onClose }) {
  const t = useTranslations('mobilePods');
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('platform');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [noDims, setNoDims] = useState(false);

  useEffect(() => {
    apiFetch('/api/sablonok', { quiet: true })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => setData({ platform: d.platform || [], user: d.user || [] }))
      .catch(() => { setData({ platform: [], user: [] }); setError(t('itemsTemplateLoadError')); });
  }, [t]);

  const apply = async (mode) => {
    setBusy(true); setError('');
    try {
      const res = await apiFetch(`/api/quotes/${quoteId}/sections/${section.id}/apply-template`, { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ template_id: selected.id, mode }),
      });
      if (!res.ok) { setError(await errorOf(res, t('voiceGenError'))); setBusy(false); return; }
      const { hasDimensions } = await res.json();
      await onDone();
      if (hasDimensions === false) { setNoDims(true); setBusy(false); return; }
      onClose();
    } catch {
      setError(t('voiceGenError'));
      setBusy(false);
    }
  };

  const q = search.trim().toLowerCase();
  const list = (data?.[tab] || []).filter(tpl => !q || `${tpl.name} ${tpl.trade || ''}`.toLowerCase().includes(q));

  if (noDims) {
    return (
      <Modal isOpen onClose={onClose} title={t('templateNoDimsTitle')} maxWidth="440px">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <span className="dk-m">{t('templateNoDimsBody')}</span>
          <button type="button" className="dk-btn dk-btn-dark" onClick={onClose} style={{ justifyContent: 'center' }}>{t('templateNoDimsOk')}</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal isOpen onClose={busy ? undefined : onClose} title={`${t('templatePickerTitle')} · ${section.name}`} maxWidth="520px">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          {[['platform', 'templateTabDefault'], ['user', 'templateTabMy']].map(([key, label]) => (
            <button key={key} type="button" className={`dk-btn ${tab === key ? 'dk-btn-dark' : 'dk-btn-l'}`} onClick={() => { setTab(key); setSelected(null); }}>
              {t(label)}
            </button>
          ))}
        </div>
        <input maxLength={LIMIT.search} className="dk-input" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('itemsTemplateSearch')} aria-label={t('itemsTemplateSearch')} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
          {!data && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
          {data && list.length === 0 && <span className="dk-m">{t(q ? 'itemsTemplateNoResults' : tab === 'user' ? 'templateEmptyMy' : 'itemsTemplateEmpty')}</span>}
          {list.map(tpl => (
            <button key={tpl.id} type="button" className="dk-note" aria-pressed={selected?.id === tpl.id} onClick={() => setSelected(tpl)}>
              <b style={{ fontSize: 14 }}>{tpl.name}</b>
              <span className="dk-m">{[tpl.trade, tpl.template_entries?.length].filter(Boolean).join(' · ')}</span>
            </button>
          ))}
        </div>
        {error && <span className="dk-error" role="alert">{error}</span>}
        {selected && existingCount > 0 && <span className="dk-m">{t('templateExistingItems', { count: existingCount })}</span>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          {existingCount > 0 && (
            <button type="button" className="dk-btn dk-btn-l" disabled={busy || !selected} onClick={() => apply('replace')}>{t('templateReplace')}</button>
          )}
          <button type="button" className="dk-btn dk-btn-dark" disabled={busy || !selected} onClick={() => apply('append')}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />} {t(existingCount > 0 ? 'templateAppend' : 'templateApplyBtn')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Copy the client's portal link, or open their view. Shown once the offer has been sent. */
export function PortalCard({ client, allowed, onLocked }) {
  const t = useTranslations('quotes');
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!allowed) { onLocked(); return; }
    try {
      await navigator.clipboard.writeText(portalLink(window.location.origin, client.email));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked: nothing was copied, so nothing is claimed */ }
  };

  return (
    <div className="dk-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <b style={{ fontSize: 14 }}>{t('clientPortalVisible')}</b>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="dk-btn dk-btn-l" onClick={copy} style={{ flex: 1, justifyContent: 'center' }}>
          <Link2 size={16} aria-hidden="true" /> {copied ? t('copied') : t('copyLink')}
        </button>
        <button type="button" className="dk-btn dk-btn-dark" disabled={!client.email} style={{ flex: 1, justifyContent: 'center' }}
          onClick={() => (allowed ? window.open(portalPreviewLink(client.email), '_blank') : onLocked())}>
          <ExternalLink size={16} aria-hidden="true" /> {t('openPortal')}
        </button>
      </div>
    </div>
  );
}
