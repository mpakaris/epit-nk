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
import AiDescribeStep from './AiDescribeStep';
import { SurveyOptions, useSurveySources } from './useSurveySources';
import { useCreateDoc } from './useCreateDoc';

export default function SurveyCreate() {
  const t = useTranslations('surveys');
  const { createSurvey, isDemoMode } = useApp();
  const doc = useCreateDoc();
  const { params } = doc;
  const { allowed: canUseAI } = useFeatureGate('ai_prompts', { inCollective: false });

  const [mode, setMode] = useState('blank'); // 'blank' | 'copy' | 'ai'
  const [title, setTitle] = useState(params.get('title') || '');
  const [location, setLocation] = useState('');
  const [clientId, setClientId] = useState(params.get('client') || '');
  const [sourceId, setSourceId] = useState('');
  const [aiSurveyId, setAiSurveyId] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(null);
  const [aiUpgrade, setAiUpgrade] = useState(false);
  const groups = useSurveySources(doc.collectives, t('desktop.workspacePersonal'));

  const duplicate = async () => {
    const source = groups.flatMap(g => g.surveys).find(s => s.id === sourceId);
    const res = await apiFetch(`/api/surveys/${sourceId}/duplicate`, { quiet: true,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ collective_id: doc.ownerCollectiveId, ...(source && { title: `${source.title}_${t('duplicateTitleSuffix')}` }) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || t('saveError')), { code: data.code, docType: data.docType });
    doc.open(`/felmeres/${data.survey.id}`);
  };

  const create = async () => {
    const survey = await createSurvey({
      title: title.trim(), notes: '', date: new Date().toISOString().split('T')[0], location: location.trim(),
      clientId, collectiveId: doc.ownerCollectiveId,
      jobId: params.get('job') || undefined, preCheckId: params.get('precheck') || undefined,
    });
    await doc.offerToCollective('survey', survey.id);
    if (mode === 'ai') { setAiSurveyId(survey.id); setBusy(false); return; }
    doc.open(`/felmeres/${survey.id}`);
  };

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      await (mode === 'copy' ? duplicate() : create());
    } catch (err) {
      if (err.code === 'LIMIT_REACHED') setLimit(err.docType);
      else setError(err.message || t('saveError'));
      setBusy(false);
    }
  };

  // The survey exists already: leaving opens it
  if (aiSurveyId) {
    const openIt = () => doc.open(`/felmeres/${aiSurveyId}`);
    return (
      <CreateDialog type="survey" doc={doc} title={t('new')} onClose={openIt} onSubmit={() => {}} busy={aiBusy}>
        <AiDescribeStep surveyId={aiSurveyId} onDone={openIt} onBusyChange={setAiBusy} />
      </CreateDialog>
    );
  }

  return (
    <>
      <CreateDialog
        type="survey" doc={doc} title={t('new')} onClose={doc.close} onSubmit={submit} busy={busy} error={error} gate={doc.gate}
        disabled={mode === 'copy' ? !sourceId : !title.trim()}
        submitLabel={mode === 'copy' ? t('duplicateBtn') : t('createSurvey')}
      >
        <WorkspaceChips collectives={doc.card ? [] : doc.collectives} value={doc.collectiveId} onChange={doc.setCollectiveId} />
        {!isDemoMode && (
          <ModeTabs
            label={t('createOptionTitle')} value={mode}
            options={[['blank', t('createOptionBlank')], ...(doc.card ? [] : [['copy', t('createOptionDuplicate')]]), ['ai', t('createOptionAI')]]}
            onChange={key => (key === 'ai' && !canUseAI ? setAiUpgrade(true) : setMode(key))}
          />
        )}
        {mode === 'copy' ? (
          <Field label={t('duplicatePickTitle')}>
            <select className="dk-input" value={sourceId} onChange={e => setSourceId(e.target.value)} disabled={!groups?.length}>
              <option value="">{groups && !groups.length ? t('duplicateEmpty') : '—'}</option>
              <SurveyOptions groups={groups} />
            </select>
          </Field>
        ) : (
          <>
            {!doc.card?.name && (
              <Field label={t('titleLabel')}>
                <input className="dk-input" autoFocus required maxLength={LIMIT.name} value={title} onChange={e => setTitle(e.target.value)} placeholder={t('titlePlaceholder')} />
              </Field>
            )}
            {!doc.card?.clientId && <ClientField collectiveId={doc.collectiveId} value={clientId} onChange={setClientId} />}
            <Field label={t('locationLabel')}>
              <input className="dk-input" maxLength={LIMIT.address} value={location} onChange={e => setLocation(e.target.value)} placeholder={t('locationPlaceholder')} />
            </Field>
          </>
        )}
      </CreateDialog>
      <UpgradeModal isOpen={!!limit} onClose={() => setLimit(null)} docType={limit} />
      <UpgradePrompt target="premium" isOpen={aiUpgrade} onClose={() => setAiUpgrade(false)} />
    </>
  );
}
