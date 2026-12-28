'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ExternalLink, Link2, Loader2, Mic, Wand2 } from 'lucide-react';
import Modal from '@/components/Modal';
import AudioRecorder from '@/components/AudioRecorder';
import { portalLink, portalPreviewLink } from '@/lib/portalLink';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { saveAiLines } from '@/lib/aiQuoteLines';
import AiLinesReview from './AiLinesReview';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { pickableTemplates } from '@/lib/templateAccess';

async function errorOf(res, fallback) {
  const { error } = await res.json().catch(() => ({}));
  return error || fallback;
}

/** AI items for one section, from typed or dictated text. */
export function AiEntriesModal({ quoteId, section, existing, onDone, onClose }) {
  const t = useTranslations('mobilePods');
  const [text, setText] = useState('');
  const [generated, setGenerated] = useState(null); // waiting for append or replace
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [micTrigger, setMicTrigger] = useState(0);

  const insert = async (lines, replace) => {
    setBusy(true); setError('');
    try {
      const failed = await saveAiLines({ quoteId, sectionId: section.id, lines, replaceIds: replace ? existing.map(e => e.id) : [] });
      await onDone();
      if (failed) { setError(await errorOf(failed, t('voiceGenError'))); setGenerated(null); setBusy(false); return; }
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
        body: JSON.stringify({ transcript: text.trim() }),
      });
      if (!res.ok) { setError(await errorOf(res, t('voiceGenError'))); setBusy(false); return; }
      const { entries } = await res.json();
      const valid = (entries || []).filter(e => e.work_description?.trim());
      if (!valid.length) { setError(t('dictateNoEntries')); setBusy(false); return; }
      setGenerated(valid); setBusy(false); // nothing is saved before the contractor accepts
    } catch {
      setError(t('voiceGenError'));
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={busy ? undefined : onClose} title={`${t('aiItemsTitle')} · ${section.name}`} maxWidth="520px">
      {generated ? (
        <AiLinesReview lines={generated} hasEntries={existing.length > 0} busy={busy} error={error} onSave={insert} onClose={onClose} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="dk-m">{t('aiDescriptionHint')}</span>
          <textarea maxLength={LIMIT.prompt} className="dk-input" autoFocus value={text} disabled={busy} onChange={e => setText(e.target.value)}
            placeholder={t('aiDescriptionPlaceholder')} style={{ height: 140, padding: '12px 14px', resize: 'vertical' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={() => setMicTrigger(n => n + 1)}>
              <Mic size={16} aria-hidden="true" /> {t('roomDictate')}
            </button>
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
  const { allowed: canUseOwn } = useFeatureGate('templates_manual');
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
  const list = (tab === 'user' ? pickableTemplates(data?.user, canUseOwn) : data?.[tab] || []).filter(tpl => !q || `${tpl.name} ${tpl.trade || ''}`.toLowerCase().includes(q));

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
        <button type="button" className="dk-btn dk-btn-l" onClick={copy} style={{ flex: 1, minWidth: 0, justifyContent: 'center', paddingInline: 10 }}>
          <Link2 size={16} style={{ flexShrink: 0 }} aria-hidden="true" /> {copied ? t('copied') : t('copyLink')}
        </button>
        <button type="button" className="dk-btn dk-btn-dark" disabled={!client.email} style={{ flex: 1, minWidth: 0, justifyContent: 'center', paddingInline: 10 }}
          onClick={() => (allowed ? window.open(portalPreviewLink(client.email), '_blank') : onLocked())}>
          <ExternalLink size={16} style={{ flexShrink: 0 }} aria-hidden="true" /> {t('openPortal')}
        </button>
      </div>
    </div>
  );
}
