'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowLeft, Loader2, Mic, Trash2, Wand2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';
import AudioRecorder from '@/components/AudioRecorder';
import { PC_FIXED_QUESTIONS } from '@/lib/preCheckQuestions';
import { LIMIT } from '@/lib/textLimits';
import SendPreCheck from './SendPreCheck';
import { apiFetch } from '@/lib/apiFetch';

const FIELD = { display: 'flex', flexDirection: 'column', gap: 6 };

export default function NewPreCheckDesktop() {
  const t = useTranslations('preCheck');
  const tm = useTranslations('mobilePods');
  const tc = useTranslations('common');
  const ts = useTranslations('surveys');
  const router = useRouter();
  const { collectives = [], activeCollectiveId, isDemoMode } = useApp();
  const { allowed } = useFeatureGate('pre_check', { inCollective: false });

  // In a collective only its owner creates documents
  const owned = collectives.filter(c => c.role === 'owner');
  const [workspace, setWorkspace] = useState(null);
  const collectiveId = workspace ?? (owned.some(c => c.collective_id === activeCollectiveId) ? activeCollectiveId : '');

  const [title, setTitle] = useState('');
  const [contact, setContact] = useState({ contact_name: '', contact_email: '', contact_phone: '' });
  const [text, setText] = useState('');
  const [questions, setQuestions] = useState(null);
  const [preCheck, setPreCheck] = useState(null);
  const [micTrigger, setMicTrigger] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const post = async (url, body) => {
    setBusy(true); setError('');
    try {
      const res = await apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || tc('genericError')); return null; }
      return data;
    } catch {
      setError(tc('genericError'));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const generate = async (event) => {
    event.preventDefault();
    const data = await post('/api/pre-checks/generate-questions', { title: title.trim(), text: text.trim() });
    if (data) setQuestions([...(data.questions || []), ...PC_FIXED_QUESTIONS]);
  };

  const save = async () => {
    const data = await post('/api/pre-checks', {
      ...contact, title: title.trim(), collective_id: collectiveId || null,
      questions: questions.filter(q => q.text?.trim()), voice_notes: [{ id: 'note1', text: text.trim() }],
    });
    if (data) setPreCheck(data.pre_check);
  };

  const listPath = `${isDemoMode ? '/demo' : ''}/elozetesek`;
  const setField = (key) => (e) => setContact(prev => ({ ...prev, [key]: e.target.value }));

  return (
    <div className="dk-page dk-mod-precheck">
      <header className="dk-mh">
        <span className="dk-gl" aria-hidden="true" />
        <button type="button" className="dk-btn dk-btn-g" onClick={() => router.push(listPath)} aria-label={tc('back')} style={{ width: 44, padding: 0, justifyContent: 'center' }}>
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span className="dk-kick">{t('listSectionTitle')}</span>
          <h1 className="dk-h1">{t('createOptionLabel')}</h1>
        </div>
      </header>

      <div className="dk-body" style={{ padding: '20px 32px', overflowY: 'auto' }}>
        <div className="dk-card" style={{ maxWidth: 640, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!allowed ? (
            <>
              <span className="dk-m">{t('premiumGate')}</span>
              <UpgradePrompt target="premium" variant="inline" />
            </>
          ) : preCheck ? (
            <>
              <b style={{ fontSize: 18 }}>{t('sendTitle')} · {preCheck.title}</b>
              <SendPreCheck preCheck={preCheck} />
              <button type="button" className="dk-btn dk-btn-l" style={{ justifyContent: 'center' }} onClick={() => router.push(`${listPath}/${preCheck.id}`)}>
                {tm('openAction')}
              </button>
            </>
          ) : questions ? (
            <>
              <b style={{ fontSize: 18 }}>{t('questionsTitle')}</b>
              <span className="dk-m">{t('questionsSubtitle')}</span>
              {questions.map((q, i) => (
                <div key={q.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <div style={{ ...FIELD, flex: 1, gap: 4 }}>
                    <input maxLength={LIMIT.line} className="dk-input" value={q.text} aria-label={`${t('stepQuestions')} ${i + 1}`}
                      onChange={e => setQuestions(prev => prev.map(x => x.id === q.id ? { ...x, text: e.target.value } : x))} />
                    {q.choices?.length > 0 && <span className="dk-m">{q.choices.join(' · ')}</span>}
                  </div>
                  <button type="button" className="dk-btn dk-btn-l" style={{ width: 44, padding: 0, justifyContent: 'center' }} aria-label={t('questionDeleteBtn')}
                    onClick={() => setQuestions(prev => prev.filter(x => x.id !== q.id))}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              ))}
              {error && <span className="dk-error" role="alert">{error}</span>}
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="dk-btn dk-btn-l" disabled={busy} onClick={() => setQuestions(null)}>{tc('back')}</button>
                <button type="button" className="dk-btn dk-btn-dark" disabled={busy || !questions.some(q => q.text?.trim())} onClick={save} style={{ flex: 1, justifyContent: 'center' }}>
                  {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />} {t('stepSend')}
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={generate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {owned.length > 0 && (
                <label style={FIELD}>
                  <b style={{ fontSize: 13 }}>{tm('workspaceLabel')}</b>
                  <select className="dk-input" value={collectiveId} onChange={e => setWorkspace(e.target.value)}>
                    <option value="">{ts('desktop.workspacePersonal')}</option>
                    {owned.map(c => <option key={c.collective_id} value={c.collective_id}>{c.name}</option>)}
                  </select>
                </label>
              )}
              <label style={FIELD}>
                <b style={{ fontSize: 13 }}>{t('titleLabel')}</b>
                <input required autoFocus maxLength={LIMIT.name} className="dk-input" value={title} onChange={e => setTitle(e.target.value)} placeholder={t('titlePlaceholder')} />
              </label>
              <label style={FIELD}>
                <b style={{ fontSize: 13 }}>{t('contactNameLabel')}</b>
                <input maxLength={LIMIT.name} className="dk-input" value={contact.contact_name} onChange={setField('contact_name')} placeholder={t('contactNamePlaceholder')} />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={FIELD}>
                  <b style={{ fontSize: 13 }}>{t('contactEmailLabel')}</b>
                  <input type="email" maxLength={LIMIT.email} className="dk-input" value={contact.contact_email} onChange={setField('contact_email')} placeholder={t('contactEmailPlaceholder')} />
                </label>
                <label style={FIELD}>
                  <b style={{ fontSize: 13 }}>{t('contactPhoneLabel')}</b>
                  <input type="tel" maxLength={LIMIT.name} className="dk-input" value={contact.contact_phone} onChange={setField('contact_phone')} placeholder={t('contactPhonePlaceholder')} />
                </label>
              </div>
              <label style={FIELD}>
                <b style={{ fontSize: 13 }}>{t('dictateTitle')}</b>
                <span className="dk-m">{t('dictateInstructions')}</span>
                <textarea required maxLength={LIMIT.prompt} className="dk-input" value={text} onChange={e => setText(e.target.value)} placeholder={t('dictateExample')} style={{ height: 130, padding: '12px 14px', resize: 'vertical' }} />
              </label>
              <button type="button" className="dk-btn dk-btn-l" style={{ alignSelf: 'flex-start' }} onClick={() => setMicTrigger(n => n + 1)}>
                <Mic size={16} aria-hidden="true" /> {tm('roomDictate')}
              </button>
              <AudioRecorder hideTriggerButton externalTrigger={micTrigger} onError={setError}
                onTranscript={spoken => setText(prev => (prev ? `${prev} ${spoken}` : spoken))} />
              {error && <span className="dk-error" role="alert">{error}</span>}
              <button type="submit" className="dk-btn dk-btn-dark" disabled={busy || !title.trim() || !text.trim()} style={{ justifyContent: 'center' }}>
                {busy ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" /> {t('generatingQuestions')}</> : <><Wand2 size={16} aria-hidden="true" /> {t('generateBtn')}</>}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
