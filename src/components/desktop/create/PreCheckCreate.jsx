'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Mic, Trash2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import AudioRecorder from '@/components/AudioRecorder';
import UpgradePrompt from '@/components/UpgradePrompt';
import SendPreCheck from '@/app/[locale]/elozetesek/desktop/SendPreCheck';
import { LIMIT } from '@/lib/textLimits';
import CreateDialog, { Field, WorkspaceChips } from './CreateDialog';
import { usePreCheckDraft } from './usePreCheckDraft';
import { useCreateDoc } from './useCreateDoc';

export default function PreCheckCreate() {
  const t = useTranslations('preCheck');
  const tm = useTranslations('mobilePods');
  const tc = useTranslations('common');
  const tq = useTranslations('quotes');
  const { isDemoMode } = useApp();
  const doc = useCreateDoc();
  const { allowed } = useFeatureGate('pre_check', { inCollective: false });
  // In a collective only its owner creates documents
  const owned = doc.collectives.filter(c => c.role === 'owner');
  const workspace = owned.some(c => c.id === doc.collectiveId) ? doc.collectiveId : null;
  const draft = usePreCheckDraft(workspace);
  const [micTrigger, setMicTrigger] = useState(0);
  const { title, contact, text, questions, preCheck, busy, error } = draft;
  const setField = (key) => (e) => draft.setContact(prev => ({ ...prev, [key]: e.target.value }));
  const dialog = { type: 'precheck', onClose: doc.close, busy, error };

  if (!isDemoMode && !allowed) {
    return (
      <CreateDialog {...dialog} title={t('createOptionLabel')} onSubmit={() => {}}>
        <span className="dk-m">{t('premiumGate')}</span>
        <UpgradePrompt target="premium" variant="inline" />
      </CreateDialog>
    );
  }

  if (preCheck) {
    return (
      <CreateDialog {...dialog} title={`${t('sendTitle')} · ${preCheck.title}`} onSubmit={() => doc.open(`/elozetesek/${preCheck.id}`)}
        submitLabel={isDemoMode ? undefined : tm('openAction')}>
        {isDemoMode ? <span className="dk-m">{tq('sendDemoNote')}</span> : <SendPreCheck preCheck={preCheck} />}
      </CreateDialog>
    );
  }

  if (questions) {
    return (
      <CreateDialog {...dialog} title={t('questionsTitle')} onSubmit={draft.save} submitLabel={t('stepSend')}
        disabled={!questions.some(q => q.text?.trim())}>
        <span className="dk-m">{t('questionsSubtitle')}</span>
        {questions.map((q, i) => (
          <div key={q.id} className="dk-cr-row">
            <div className="dk-cr-field" style={{ flex: 1 }}>
              <input className="dk-input" maxLength={LIMIT.line} value={q.text} aria-label={`${t('stepQuestions')} ${i + 1}`}
                onChange={e => draft.setQuestions(prev => prev.map(x => (x.id === q.id ? { ...x, text: e.target.value } : x)))} />
              {q.choices?.length > 0 && <span className="dk-m">{q.choices.join(' · ')}</span>}
            </div>
            <button type="button" className="dk-btn dk-btn-l dk-cr-plus" aria-label={t('questionDeleteBtn')}
              onClick={() => draft.setQuestions(prev => prev.filter(x => x.id !== q.id))}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
        <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={() => draft.setQuestions(null)}>{tc('back')}</button>
      </CreateDialog>
    );
  }

  return (
    <CreateDialog {...dialog} title={t('createOptionLabel')} onSubmit={draft.generate}
      submitLabel={busy ? t('generatingQuestions') : t('generateBtn')} disabled={!title.trim() || !text.trim()}>
      <WorkspaceChips collectives={owned} value={workspace} onChange={doc.setCollectiveId} />
      <Field label={t('titleLabel')}>
        <input className="dk-input" required autoFocus maxLength={LIMIT.name} value={title} onChange={e => draft.setTitle(e.target.value)} placeholder={t('titlePlaceholder')} />
      </Field>
      <Field label={t('dictateTitle')}>
        <textarea className="dk-input dk-cr-text" required maxLength={LIMIT.prompt} value={text} onChange={e => draft.setText(e.target.value)} placeholder={t('dictateExample')} />
      </Field>
      <button type="button" className="dk-btn dk-btn-l" onClick={() => setMicTrigger(n => n + 1)}>
        <Mic size={16} aria-hidden="true" /> {tm('roomDictate')}
      </button>
      <AudioRecorder hideTriggerButton externalTrigger={micTrigger} onError={draft.setError}
        onTranscript={spoken => draft.setText(prev => (prev ? `${prev} ${spoken}` : spoken))} />
      <Field label={t('contactNameLabel')}>
        <input className="dk-input" maxLength={LIMIT.name} value={contact.contact_name} onChange={setField('contact_name')} placeholder={t('contactNamePlaceholder')} />
      </Field>
      <div className="dk-cr-row">
        <Field label={t('contactEmailLabel')}>
          <input type="email" className="dk-input" maxLength={LIMIT.email} value={contact.contact_email} onChange={setField('contact_email')} />
        </Field>
        <Field label={t('contactPhoneLabel')}>
          <input type="tel" className="dk-input" maxLength={LIMIT.name} value={contact.contact_phone} onChange={setField('contact_phone')} />
        </Field>
      </div>
    </CreateDialog>
  );
}
