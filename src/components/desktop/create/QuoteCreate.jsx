'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradeModal from '@/components/UpgradeModal';
import UpgradePrompt from '@/components/UpgradePrompt';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import CreateDialog, { Field, ModeTabs, WorkspaceChips } from './CreateDialog';
import ClientField from './ClientField';
import { CopyOfferFields, AiOfferFields } from './OfferStartFields';
import { copyQuoteSections } from './copyQuoteSections';
import { SurveyOptions, useSurveySources } from './useSurveySources';
import { useCreateDoc } from './useCreateDoc';

export default function QuoteCreate() {
  const t = useTranslations('quotes');
  const ts = useTranslations('surveys');
  const { quotes = [], currentUser, createQuote, createQuoteSection, createQuoteEntry, cacheQuote, isDemoMode } = useApp();
  const doc = useCreateDoc();
  const { params } = doc;
  const { allowed: canUseAI } = useFeatureGate('ai_prompts', { inCollective: !!doc.collectiveId });

  const [mode, setMode] = useState('blank'); // 'blank' | 'copy' | 'ai'
  const [title, setTitle] = useState(params.get('title') || '');
  const [clientId, setClientId] = useState(params.get('client_id') || params.get('client') || '');
  const [surveyId, setSurveyId] = useState(params.get('from_survey') || params.get('survey') || '');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [source, setSource] = useState({ id: '', data: null });
  const [sectionIds, setSectionIds] = useState(new Set());
  const [aiText, setAiText] = useState('');
  const [labourOnly, setLabourOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(null);
  const [aiUpgrade, setAiUpgrade] = useState(false);
  const groups = useSurveySources(doc.selected ? [doc.selected] : [], ts('desktop.workspacePersonal'), includeInactive);
  const survey = (groups || []).flatMap(g => g.surveys).find(s => s.id === surveyId);

  const pickSurvey = (id) => {
    setSurveyId(id);
    const picked = (groups || []).flatMap(g => g.surveys).find(s => s.id === id);
    if (!picked) return;
    if (!title) setTitle(picked.title || '');
    if (!clientId && picked.client_id) setClientId(picked.client_id);
  };

  const pickSource = async (quoteId) => {
    setSource({ id: quoteId, data: null });
    setSectionIds(new Set());
    if (!quoteId) return;
    const res = await apiFetch(`/api/quotes/${quoteId}`, { quiet: true });
    if (!res.ok) { setError(t('saveError')); return; }
    const data = await res.json();
    setSource(current => (current.id === quoteId ? { id: quoteId, data } : current));
    setSectionIds(new Set((data.sections || []).map(s => s.id)));
  };
  const toggleSection = (id) => setSectionIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const taxPercent = () => Number(localStorage.getItem('last_tax_percent') ?? currentUser?.default_tax_percent ?? 27) || 0;

  const createWithAI = async () => {
    const res = await apiFetch('/api/quotes/ai-generate', { quiet: true,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: aiText.trim(), title: title.trim(), client_id: clientId || null,
        collective_id: doc.collectiveId, tax_percent: taxPercent(), labourOnly, job_id: params.get('job') || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || t('saveError')), { code: data.code, docType: data.docType });
    // So the detail page finds it at once
    const created = await apiFetch(`/api/quotes/${data.quoteId}`, { quiet: true });
    if (created.ok) {
      const { quote } = await created.json();
      if (quote) cacheQuote(quote);
    }
    doc.open(`/ajanlatok/${data.quoteId}`);
  };

  const create = async () => {
    const fromSurvey = mode === 'blank' && surveyId;
    const quote = await createQuote({
      title: title.trim(), location: params.get('location') || survey?.location || '', workType: '',
      description: params.get('description') || survey?.notes || '', startDate: null, endDate: null,
      clientId: clientId || null, taxPercent: taxPercent(),
      surveyId: fromSurvey || null, collectiveId: doc.ownerCollectiveId,
      jobId: params.get('job') || undefined, preCheckId: params.get('precheck') || undefined,
    });
    await doc.offerToCollective('quote', quote.id);
    if (mode === 'copy') {
      await copyQuoteSections({ source: source.data, sectionIds, quoteId: quote.id, userId: currentUser.id, createQuoteSection, createQuoteEntry });
    }
    if (fromSurvey) {
      await apiFetch(`/api/quotes/${quote.id}/import-survey`, { quiet: true,
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
      }).catch(() => {});
    }
    doc.open(`/ajanlatok/${quote.id}`);
  };

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      await (mode === 'ai' ? createWithAI() : create());
    } catch (err) {
      if (err.code === 'LIMIT_REACHED') setLimit(err.docType);
      else setError(err.message || t('saveError'));
      setBusy(false);
    }
  };

  // The AI route creates directly in the collective, which only its owner may do
  const tabs = [['blank', t('originBlankTitle')], ['copy', t('originDuplicateTitle')], ...(doc.isContributor ? [] : [['ai', t('originAiTitle')]])];
  const incomplete = !title.trim() || (mode === 'copy' && !source.data) || (mode === 'ai' && !aiText.trim());

  return (
    <>
      <CreateDialog
        type="quote" doc={doc} title={t('new')} onClose={doc.close} onSubmit={submit} busy={busy} error={error} gate={doc.gate}
        disabled={incomplete} submitLabel={t('createQuote')}
      >
        <WorkspaceChips collectives={doc.card ? [] : doc.collectives} value={doc.collectiveId} onChange={(id) => { doc.setCollectiveId(id); setSurveyId(''); }} />
        {!isDemoMode && (
          <ModeTabs label={t('originTitle')} value={mode} options={tabs}
            onChange={key => (key === 'ai' && !canUseAI ? setAiUpgrade(true) : setMode(key))} />
        )}
        {!doc.card?.name && (
          <Field label={t('metaTitle')}>
            <input className="dk-input" autoFocus required maxLength={LIMIT.name} value={title} onChange={e => setTitle(e.target.value)} placeholder={t('metaTitlePlaceholder')} />
          </Field>
        )}
        {!doc.card?.clientId && <ClientField collectiveId={doc.collectiveId} value={clientId} onChange={setClientId} />}
        {mode === 'blank' && (
          <>
            <Field label={t('desktop.surveyTemplate')}>
              <select className="dk-input" value={surveyId} onChange={e => pickSurvey(e.target.value)} disabled={!groups?.length}>
                <option value="">{!groups ? t('surveysLoading') : groups.length ? '—' : t('surveysEmpty')}</option>
                <SurveyOptions groups={groups} />
              </select>
            </Field>
            {!isDemoMode && !doc.card && (
              <label className="dk-cr-check">
                <input type="checkbox" checked={includeInactive} onChange={e => setIncludeInactive(e.target.checked)} />
                {t('surveysShowInactive')}
              </label>
            )}
          </>
        )}
        {mode === 'copy' && (
          <CopyOfferFields quotes={quotes.filter(q => !q.deleted_at)} source={source} selected={sectionIds} onPickQuote={pickSource} onToggle={toggleSection} />
        )}
        {mode === 'ai' && (
          <AiOfferFields text={aiText} onText={setAiText} labourOnly={labourOnly} onLabourOnly={setLabourOnly} onError={setError} busy={busy} />
        )}
      </CreateDialog>
      <UpgradeModal isOpen={!!limit} onClose={() => setLimit(null)} docType={limit} />
      <UpgradePrompt target="premium" isOpen={aiUpgrade} onClose={() => setAiUpgrade(false)} />
    </>
  );
}
