'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { isEffectivePremium } from '@/lib/subscriptionLimits';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';
import { formatDate } from '@/lib/constants';
import QuickClientSheet from '@/app/[locale]/ajanlatok/mobile/QuickClientSheet';
import AudioRecorder from '@/components/AudioRecorder';
import Modal from '@/components/Modal';
import Sheet from '@/components/mobile/Sheet';

export default function NewSurveyMobile() {
  const t = useTranslations('mobilePods');
  const tS = useTranslations('surveys');
  const tc = useTranslations('common');
  const tP = useTranslations('preCheck');
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    currentUser, collectives, clients, surveys,
    createSurvey, createClient, isDemoMode, profile,
  } = useApp();

  const p = (path) => isDemoMode ? `/demo${path}` : path;

  // Auto-select precheck mode — stay on step 1 so user picks workspace first
  useEffect(() => {
    if (searchParams.get('mode') === 'precheck') {
      setMode('precheck');
      setStep(1);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Step 1: workspace, Step 2: option, Step 3+: depends on mode
  // precheck mode: 3=contact, 4=dictate, 5=review questions, 6=send
  const [step, setStep] = useState(1);
  const [selectedWs, setSelectedWs] = useState('personal');
  const [mode, setMode] = useState(null); // 'blank' | 'duplicate' | 'ai' | 'precheck'

  // Pre-check state
  const [pcId, setPcId] = useState(null);
  const [pcTitle, setPcTitle] = useState('');
  const [pcEmail, setPcEmail] = useState('');
  const [pcPhone, setPcPhone] = useState('');
  const [pcName, setPcName] = useState('');
  const [pcDictateText, setPcDictateText] = useState('');
  const [pcQuestions, setPcQuestions] = useState([]);
  const [pcCurrentQ, setPcCurrentQ] = useState(0);
  const [pcEditingQ, setPcEditingQ] = useState(null);
  const [pcEditQText, setPcEditQText] = useState('');
  const [pcTriggerCount, setPcTriggerCount] = useState(0);
  const [pcGenerating, setPcGenerating] = useState(false);
  const [pcGenError, setPcGenError] = useState('');
  const [pcSending, setPcSending] = useState(false);
  const [pcLink, setPcLink] = useState('');
  const [pcLinkCopied, setPcLinkCopied] = useState(false);
  const [pcEmailSent, setPcEmailSent] = useState(false);
  const [pcEmailSending, setPcEmailSending] = useState(false);

  // Blank / AI form state
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [clientSheet, setClientSheet] = useState(false);

  // Duplicate state — grouped by workspace
  const [dupGroups, setDupGroups] = useState([]); // { id, name, surveys, colors }[]
  const [dupExpanded, setDupExpanded] = useState({}); // { [groupId]: boolean }
  const [dupLoading, setDupLoading] = useState(false);
  const [dupSearch, setDupSearch] = useState('');
  const [sourceSurveyId, setSourceSurveyId] = useState(null);

  // AI voice notes state (step 4)
  const [aiSurveyId, setAiSurveyId] = useState(null);
  const [voiceNotes, setVoiceNotes] = useState([]); // { id, text, created_at }[]
  const [triggerCount, setTriggerCount] = useState(0);
  const [editingNote, setEditingNote] = useState(null);
  const [editText, setEditText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');

  const collectiveId = selectedWs === 'personal' ? null : selectedWs;

  const loadDupSurveys = useCallback(async () => {
    setDupLoading(true);
    try {
      if (isDemoMode) {
        const groups = (surveys || []).length
          ? [{ id: 'personal', name: t('personal'), surveys: surveys || [], colors: PERSONAL_COLOR }]
          : [];
        setDupGroups(groups);
        setDupExpanded(Object.fromEntries(groups.map((g, i) => [g.id, i === 0])));
        return;
      }

      // Load personal + each collective in parallel
      const colList = (collectives || []);
      const [personalRes, ...colReses] = await Promise.all([
        fetch('/api/surveys/for-offer-template'),
        ...colList.map(col => fetch(`/api/surveys/for-offer-template?collective_id=${col.collective_id}`)),
      ]);

      const personalData = personalRes.ok ? await personalRes.json() : { surveys: [] };
      const personalSurveys = (personalData.surveys || []).filter(s => !s.collective_id);

      const groups = [];
      if (personalSurveys.length) {
        groups.push({ id: 'personal', name: t('personal'), surveys: personalSurveys, colors: PERSONAL_COLOR });
      }
      for (let i = 0; i < colList.length; i++) {
        const col = colList[i];
        const data = colReses[i].ok ? await colReses[i].json() : { surveys: [] };
        const colSurveys = (data.surveys || []).filter(s => s.collective_id === col.collective_id);
        if (colSurveys.length) {
          groups.push({ id: col.collective_id, name: col.name, surveys: colSurveys, colors: podColor(col.collective_id) });
        }
      }

      setDupGroups(groups);
      setDupExpanded(Object.fromEntries(groups.map((g, i) => [g.id, i === 0])));
    } finally {
      setDupLoading(false);
    }
  }, [collectives, isDemoMode, surveys, t]);

  const handleSelectMode = (selectedMode) => {
    setMode(selectedMode);
    if (selectedMode === 'duplicate') loadDupSurveys();
    setStep(3);
  };

  const handleSubmitBlank = useCallback(async () => {
    if (!title.trim()) { setError(tS('titleRequired')); return; }

    if (profile && !isEffectivePremium(profile) && surveys.length >= 5) {
      setError(t('surveyLimitReached'));
      return;
    }

    setSaving(true);
    setError('');
    try {
      const survey = await createSurvey({ title: title.trim(), clientId: clientId || null, collectiveId });
      router.push(isDemoMode ? `/demo/felmeres/${survey.id}` : `/felmeres/${survey.id}`);
    } catch (e) {
      setError(e.message || tS('saveError'));
      setSaving(false);
    }
  }, [title, clientId, collectiveId, surveys, profile, createSurvey, router, isDemoMode, tS, t]);

  const handleSubmitAI = useCallback(async () => {
    if (!title.trim()) { setError(tS('titleRequired')); return; }

    if (profile && !isEffectivePremium(profile) && surveys.length >= 5) {
      setError(t('surveyLimitReached'));
      return;
    }

    setSaving(true);
    setError('');
    try {
      const survey = await createSurvey({ title: title.trim(), clientId: clientId || null, collectiveId });
      setAiSurveyId(survey.id);
      setStep(4);
    } catch (e) {
      setError(e.message || tS('saveError'));
    } finally {
      setSaving(false);
    }
  }, [title, clientId, collectiveId, surveys, profile, createSurvey, tS, t]);

  const handleDuplicate = useCallback(async () => {
    if (!sourceSurveyId) return;

    if (profile && !isEffectivePremium(profile) && surveys.length >= 5) {
      setError(t('surveyLimitReached'));
      return;
    }

    setSaving(true);
    setError('');
    try {
      const sourceTitle = dupGroups.flatMap(g => g.surveys).find(s => s.id === sourceSurveyId)?.title || '';
      const dupTitle = sourceTitle ? `${sourceTitle}_${tS('duplicateTitleSuffix')}` : undefined;
      const res = await fetch(`/api/surveys/${sourceSurveyId}/duplicate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collective_id: collectiveId, ...(dupTitle && { title: dupTitle }) }),
      });
      if (!res.ok) {
        const { error: errMsg } = await res.json().catch(() => ({}));
        setError(errMsg || tS('saveError'));
        setSaving(false);
        return;
      }
      const { survey } = await res.json();
      router.push(isDemoMode ? `/demo/felmeres/${survey.id}` : `/felmeres/${survey.id}`);
    } catch (e) {
      setError(e.message || tS('saveError'));
      setSaving(false);
    }
  }, [sourceSurveyId, collectiveId, surveys, profile, router, isDemoMode, tS, t, dupGroups]);

  // AI voice notes handlers
  const handleAddRecording = useCallback(async (transcript) => {
    const note = { id: crypto.randomUUID(), text: transcript, created_at: new Date().toISOString() };
    const updated = [...voiceNotes, note];
    setVoiceNotes(updated);
    if (aiSurveyId) {
      await fetch(`/api/surveys/${aiSurveyId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_notes: updated }),
      });
    }
  }, [voiceNotes, aiSurveyId]);

  const handleSaveEdit = useCallback(async () => {
    if (!editingNote) return;
    const updated = voiceNotes.map(n => n.id === editingNote.id ? { ...n, text: editText } : n);
    setVoiceNotes(updated);
    setEditingNote(null);
    if (aiSurveyId) {
      await fetch(`/api/surveys/${aiSurveyId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_notes: updated }),
      });
    }
  }, [editingNote, editText, voiceNotes, aiSurveyId]);

  const handleDeleteNote = useCallback(async (noteId) => {
    const updated = voiceNotes.filter(n => n.id !== noteId);
    setVoiceNotes(updated);
    setEditingNote(null);
    if (aiSurveyId) {
      await fetch(`/api/surveys/${aiSurveyId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_notes: updated }),
      });
    }
  }, [voiceNotes, aiSurveyId]);

  const handleGenerate = useCallback(async () => {
    if (!aiSurveyId) return;
    setGenerating(true);
    setGenError('');
    try {
      const res = await fetch(`/api/surveys/${aiSurveyId}/generate-from-voice`, { method: 'POST' });
      if (!res.ok) {
        const { error: errMsg } = await res.json().catch(() => ({}));
        setGenError(errMsg || t('voiceGenError'));
        return;
      }
      router.push(isDemoMode ? `/demo/felmeres/${aiSurveyId}` : `/felmeres/${aiSurveyId}`);
    } catch (e) {
      setGenError(e.message || t('voiceGenError'));
    } finally {
      setGenerating(false);
    }
  }, [aiSurveyId, isDemoMode, router, t]);

  // ── Pre-check handlers ───────────────────────────────────────────────────
  const handlePcCreateAndAdvance = useCallback(async () => {
    if (!pcTitle.trim()) { setPcGenError(tP('titleLabel') + ' kötelező.'); return; }
    if (!pcEmail.trim() && !pcPhone.trim()) { setPcGenError('E-mail cím vagy telefonszám szükséges.'); return; }
    setSaving(true);
    setPcGenError('');
    try {
      const res = await fetch('/api/pre-checks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title:         pcTitle.trim(),
          contact_email: pcEmail.trim() || null,
          contact_phone: pcPhone.trim() || null,
          contact_name:  pcName.trim()  || null,
          collective_id: collectiveId   || null,
        }),
      });
      if (!res.ok) {
        const { error: msg } = await res.json().catch(() => ({}));
        setPcGenError(msg || 'Hiba történt.');
        return;
      }
      const { pre_check } = await res.json();
      setPcId(pre_check.id);
      setStep(4);
    } finally {
      setSaving(false);
    }
  }, [pcTitle, pcEmail, pcPhone, pcName, collectiveId, tP]);

  // Dictation result appended into the shared textarea
  const handlePcAddVoice = useCallback((transcript) => {
    setPcDictateText(prev => prev ? `${prev} ${transcript}` : transcript);
  }, []);

  const handlePcGenerate = useCallback(async () => {
    if (!pcId || !pcDictateText.trim()) return;
    setPcGenerating(true);
    setPcGenError('');
    try {
      // Save text as voice_notes first, then generate
      await fetch(`/api/pre-checks/${pcId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_notes: [{ id: 'note1', text: pcDictateText.trim() }] }),
      });
      const res = await fetch(`/api/pre-checks/${pcId}/generate-questions`, { method: 'POST' });
      if (!res.ok) {
        const { error: msg } = await res.json().catch(() => ({}));
        setPcGenError(msg || tP('generatingQuestions'));
        return;
      }
      const { questions } = await res.json();
      setPcQuestions(questions);
      setStep(5);
    } finally {
      setPcGenerating(false);
    }
  }, [pcId, pcDictateText, tP]);

  const handlePcDeleteQuestion = useCallback(async (qId) => {
    const updated = pcQuestions.filter(q => q.id !== qId);
    setPcQuestions(updated);
    setPcCurrentQ(i => Math.min(i, Math.max(0, updated.length - 1)));
    if (pcId) {
      await fetch(`/api/pre-checks/${pcId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questions: updated }),
      });
    }
  }, [pcQuestions, pcId]);

  const handlePcSaveEditQ = useCallback(async () => {
    if (!pcEditingQ) return;
    const updated = pcQuestions.map(q => q.id === pcEditingQ.id ? { ...q, text: pcEditQText.trim() } : q);
    setPcQuestions(updated);
    setPcEditingQ(null);
    if (pcId) {
      await fetch(`/api/pre-checks/${pcId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questions: updated }),
      });
    }
  }, [pcEditingQ, pcEditQText, pcQuestions, pcId]);

  // Step 5 → 6: just resolve the token and advance; don't send yet
  const handlePcAdvanceToSend = useCallback(async () => {
    if (!pcId) return;
    setPcSending(true);
    setPcGenError('');
    try {
      const detailRes = await fetch(`/api/pre-checks/${pcId}`);
      if (!detailRes.ok) { setPcGenError('Hiba történt. Kérjük, próbáld újra.'); return; }
      const { pre_check } = await detailRes.json();
      const token = pre_check?.token;
      if (!token) { setPcGenError('Token nem elérhető.'); return; }
      setPcLink(`${window.location.origin}/precheck/${token}`);
      setStep(6);
    } finally {
      setPcSending(false);
    }
  }, [pcId]);

  // Step 6: send email on demand
  const handlePcSendEmail = useCallback(async () => {
    if (!pcId || !pcLink || !pcEmail.trim()) return;
    setPcEmailSending(true);
    try {
      await fetch('/api/pre-checks/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pcId, link: pcLink }),
      });
      setPcEmailSent(true);
    } finally {
      setPcEmailSending(false);
    }
  }, [pcId, pcLink, pcEmail]);

  const handlePcCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(pcLink);
      setPcLinkCopied(true);
      setTimeout(() => setPcLinkCopied(false), 2000);
    } catch {}
  }, [pcLink]);

  // Workspace list for step 1
  const workspaces = [
    { id: 'personal', isPersonal: true, name: t('personal'), desc: t('personalSub'), icon: 'personal', colors: PERSONAL_COLOR },
    ...(collectives || []).filter(c => c.role === 'owner' || c.role === 'admin').map(col => ({
      id: col.collective_id,
      isPersonal: false,
      name: col.name,
      desc: `${t('collective')} · ${(col.members || []).length} tag`,
      icon: 'collective',
      colors: podColor(col.collective_id),
    })),
  ];

  const headerBg = '#0A7F72';
  const headerDeep = '#06302C';
  const headerFg = '#FFFFFF';
  const headerSoft = 'rgba(255,255,255,0.88)';
  const headerGlass = 'rgba(255,255,255,0.18)';
  const headerGlow = 'rgba(255,255,255,0.10)';

  const stepTotal = mode === 'ai' ? 4 : mode === 'precheck' ? 6 : 3;
  const stepHeading = step === 1 ? t('destination')
    : step === 2 ? tS('createOptionTitle')
    : step === 4 && mode === 'ai' ? t('voiceNotesTitle')
    : step === 3 && mode === 'precheck' ? tP('stepContact')
    : step === 4 && mode === 'precheck' ? tP('stepDictate')
    : step === 5 && mode === 'precheck' ? tP('questionsTitle')
    : step === 6 && mode === 'precheck' ? tP('sendTitle')
    : mode === 'duplicate' ? tS('duplicatePickTitle')
    : t('details');

  const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  return (
    <div className="pod-screen-dark" style={{ position: 'relative', minHeight: 'var(--100vh, 100dvh)', background: headerDeep, color: '#fff', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      {/* Scrollable content */}
      <div style={{ overflowY: 'auto', paddingBottom: 'calc(env(safe-area-inset-bottom) + 170px)', background: headerDeep }}>

        {/* Document header */}
        <header style={{ position: 'relative', overflow: 'hidden', boxSizing: 'border-box', padding: '18px 16px 20px', borderRadius: '0 0 32px 32px', background: headerBg, color: headerFg, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: headerGlow }} />
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button onClick={() => router.back()} aria-label={t('close')} style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: headerGlass, color: headerFg, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
            <span style={{ height: 36, padding: '0 14px', borderRadius: 18, fontSize: 13, fontWeight: 700, background: headerGlass, display: 'inline-flex', alignItems: 'center' }}>
              {t('step', { step, total: stepTotal })}
            </span>
            <span style={{ width: 48 }} />
          </div>
          <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: headerSoft }}>
            {tS('new')}
          </span>
          <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {stepHeading}
          </h1>
        </header>

        {/* Step 1: Choose workspace */}
        {step === 1 && (
          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {workspaces.map(ws => {
              const isOn = ws.id === selectedWs;
              const { bg, fg } = ws.colors;
              const ringColor = isOn ? bg : '#C9C5BA';
              return (
                <button key={ws.id} onClick={() => setSelectedWs(ws.id)} aria-pressed={isOn}
                  style={{ minHeight: 120, padding: 16, border: 0, borderRadius: 26, background: '#fff', color: 'var(--m-ink)', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 14, boxShadow: isOn ? `0 0 0 3px ${bg}, inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)` : 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)', cursor: 'pointer' }}>
                  <span style={{ flexShrink: 0, width: 56, height: 56, borderRadius: 28, background: bg, color: fg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {ws.isPersonal
                      ? <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>
                      : <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6M16 5a3.5 3.5 0 010 7M18 14c2.2.6 3.5 2.6 3.5 6"/></svg>
                    }
                  </span>
                  <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700 }}>{ws.name}</span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: '#4A4F57' }}>{ws.desc}</span>
                  </span>
                  <span style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 15, border: `2px solid ${ringColor}`, background: isOn ? bg : 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {isOn && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
                  </span>
                </button>
              );
            })}

            {selectedWs !== 'personal' && (
              <div style={{ boxSizing: 'border-box', padding: '14px 16px', borderRadius: 22, background: '#FFF3E3', color: '#6B3300', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true"><path d="M12 8v5M12 16h.01M12 3a9 9 0 100 18 9 9 0 000-18z"/></svg>
                <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>
                  <b>{t('shareWarning')}</b><br/>
                  {t('shareWarningBody')}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Choose option */}
        {step === 2 && (
          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Blank */}
            <button type="button" onClick={() => handleSelectMode('blank')}
              style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '18px', border: 0, borderRadius: 26, background: '#fff', color: 'var(--m-ink)', textAlign: 'left', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)', cursor: 'pointer' }}>
              <span style={{ flexShrink: 0, width: 56, height: 56, borderRadius: 28, background: '#DCFCE7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
              </span>
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700 }}>{tS('createOptionBlank')}</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#4A4F57' }}>{tS('createOptionBlankDesc')}</span>
              </span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" color="#C9C5BA" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
            </button>

            {/* Duplicate */}
            <button type="button" onClick={() => handleSelectMode('duplicate')}
              style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '18px', border: 0, borderRadius: 26, background: '#fff', color: 'var(--m-ink)', textAlign: 'left', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)', cursor: 'pointer' }}>
              <span style={{ flexShrink: 0, width: 56, height: 56, borderRadius: 28, background: '#EDE7FB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#6D3FD1" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
              </span>
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700 }}>{tS('createOptionDuplicate')}</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#4A4F57' }}>{tS('createOptionDuplicateDesc')}</span>
              </span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" color="#C9C5BA" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
            </button>

            {/* AI */}
            <button type="button" onClick={() => handleSelectMode('ai')}
              style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '18px', border: 0, borderRadius: 26, background: '#fff', color: 'var(--m-ink)', textAlign: 'left', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)', cursor: 'pointer' }}>
              <span style={{ flexShrink: 0, width: 56, height: 56, borderRadius: 28, background: '#FFF7ED', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#EA580C" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 4V2m0 2a7 7 0 010 14m0-14H9m6 14H9m6 0v2m-6-2v2m-6-9h2m14 0h2M5.6 6.4l1.4 1.4m9.6-1.4l-1.4 1.4M5.6 17.6l1.4-1.4m9.6 1.4l-1.4-1.4"/></svg>
              </span>
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700 }}>{tS('createOptionAI')}</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#4A4F57' }}>{tS('createOptionAIDesc')}</span>
              </span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" color="#C9C5BA" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
            </button>

            {/* Pre-check (Premium) */}
            <button type="button" onClick={() => {
              if (profile && !isEffectivePremium(profile)) { setError(tP('premiumGate')); return; }
              handleSelectMode('precheck');
            }}
              style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '18px', border: 0, borderRadius: 26, background: '#fff', color: 'var(--m-ink)', textAlign: 'left', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)', cursor: 'pointer', position: 'relative' }}>
              <span style={{ flexShrink: 0, width: 56, height: 56, borderRadius: 28, background: '#E0F2FE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>
              </span>
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700 }}>{tP('createOptionLabel')}</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#4A4F57' }}>{tP('createOptionDesc')}</span>
              </span>
              <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 800, letterSpacing: '.06em', padding: '3px 8px', borderRadius: 8, background: '#F0F9FF', color: headerBg, border: '1px solid #BAE6FD' }}>PRO</span>
            </button>
          </div>
        )}

        {/* Step 3: Blank / AI form */}
        {step === 3 && (mode === 'blank' || mode === 'ai') && (
          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>{tS('titleLabel')}</span>
              <input
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder={tS('titlePlaceholder')}
                autoFocus
                style={{ width: '100%', boxSizing: 'border-box', height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: 'var(--m-ink)', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7)' }}
              />
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>{tS('clientLabel')}</span>
              <div style={{ display: 'flex', gap: 10 }}>
                <select
                  value={clientId}
                  onChange={e => setClientId(e.target.value)}
                  style={{ flex: 1, height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: 'var(--m-ink)', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7)', appearance: 'none' }}>
                  <option value="">— {tS('clientLabel')} —</option>
                  {(clients || []).map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <button onClick={() => setClientSheet(true)} aria-label={t('newClient')} style={{ flexShrink: 0, width: 56, height: 56, border: 0, borderRadius: 28, background: '#fff', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                </button>
              </div>
            </div>

            {error && (
              <div style={{ padding: '12px 16px', borderRadius: 20, background: 'var(--m-danger-bg)', color: 'var(--m-danger)', fontSize: 14, fontWeight: 600 }}>{error}</div>
            )}
          </div>
        )}

        {/* Step 3: Duplicate picker — workspace pods */}
        {step === 3 && mode === 'duplicate' && (
          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Search */}
            <div style={{ position: 'relative' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="2.2" strokeLinecap="round" style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
              <input
                type="text"
                value={dupSearch}
                onChange={e => setDupSearch(e.target.value)}
                placeholder={tS('duplicateSearch')}
                style={{ width: '100%', boxSizing: 'border-box', height: 52, border: 0, borderRadius: 20, background: 'rgba(255,255,255,0.14)', padding: '0 16px 0 46px', fontSize: 16, fontWeight: 500, color: '#fff', outline: 'none' }}
              />
            </div>

            {error && (
              <div style={{ padding: '12px 16px', borderRadius: 20, background: 'var(--m-danger-bg)', color: 'var(--m-danger)', fontSize: 14, fontWeight: 600 }}>{error}</div>
            )}

            {dupLoading ? (
              <div style={{ textAlign: 'center', padding: '32px 0', color: 'rgba(255,255,255,0.6)', fontSize: 15 }}>{tS('saving')}</div>
            ) : dupGroups.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 0', color: 'rgba(255,255,255,0.6)', fontSize: 15 }}>{tS('duplicateEmpty')}</div>
            ) : (
              dupGroups.map(group => {
                const matched = dupSearch
                  ? group.surveys.filter(s => norm(s.title).includes(norm(dupSearch)) || norm(s.location || '').includes(norm(dupSearch)))
                  : group.surveys;
                if (matched.length === 0) return null;
                const isExpanded = dupSearch ? true : dupExpanded[group.id] !== false;
                return (
                  <div key={group.id} style={{ borderRadius: 24, overflow: 'hidden', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)' }}>
                    {/* Pod header */}
                    <button type="button"
                      onClick={() => !dupSearch && setDupExpanded(prev => Object.fromEntries(Object.keys(prev).map(k => [k, k === group.id ? !prev[k] : false])))}
                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', background: group.colors.deep || '#15181E', border: 0, cursor: dupSearch ? 'default' : 'pointer', textAlign: 'left' }}>
                      <span style={{ width: 12, height: 12, borderRadius: 6, background: group.colors.bg || '#2A2F3A', flexShrink: 0 }} />
                      <span style={{ flex: 1, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 17, fontWeight: 700, color: '#fff' }}>{group.name}</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.45)', marginRight: 4 }}>{matched.length}</span>
                      {!dupSearch && (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.4" strokeLinecap="round"
                          style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                          <path d="M6 9l6 6 6-6"/>
                        </svg>
                      )}
                    </button>

                    {/* Survey rows */}
                    <div style={{ display: 'grid', gridTemplateRows: isExpanded ? '1fr' : '0fr', transition: 'grid-template-rows 0.25s ease' }}>
                      <div style={{ overflow: 'hidden' }}>
                        {matched.map(s => {
                          const isSelected = s.id === sourceSurveyId;
                          return (
                            <button key={s.id} type="button" onClick={() => setSourceSurveyId(s.id)}
                              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', background: isSelected ? '#E8F8F5' : '#fff', border: 0, borderTop: '1px solid #F0F0F2', cursor: 'pointer', textAlign: 'left' }}>
                              <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                                <span style={{ fontWeight: 700, fontSize: 15, color: isSelected ? headerBg : 'var(--m-ink)' }}>{s.title}</span>
                                {(s.location || s.date) && (
                                  <span style={{ fontSize: 13, fontWeight: 500, color: isSelected ? headerBg : '#8A8E95' }}>
                                    {[s.location, s.date ? formatDate(s.date) : null].filter(Boolean).join(' · ')}
                                  </span>
                                )}
                              </span>
                              {isSelected && (
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={headerBg} strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Pre-check Step 3: Contact */}
        {step === 3 && mode === 'precheck' && (
          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>{tP('titleLabel')}</span>
              <input value={pcTitle} onChange={e => setPcTitle(e.target.value)} placeholder={tP('titlePlaceholder')} autoFocus
                style={{ width: '100%', boxSizing: 'border-box', height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: 'var(--m-ink)', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7)' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 50, opacity: pcPhone.trim() ? 0.35 : 1 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>{tP('contactEmailLabel')}</span>
              <input type="email" value={pcEmail} onChange={e => setPcEmail(e.target.value)} placeholder={tP('contactEmailPlaceholder')} inputMode="email"
                disabled={!!pcPhone.trim()}
                style={{ width: '100%', boxSizing: 'border-box', height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: 'var(--m-ink)', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7)' }} />
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.2)' }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.5)' }}>{tP('contactOrSeparator')}</span>
              <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.2)' }} />
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, opacity: pcEmail.trim() ? 0.35 : 1 }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>{tP('contactPhoneLabel')}</span>
              <input type="tel" value={pcPhone} onChange={e => setPcPhone(e.target.value)} placeholder={tP('contactPhonePlaceholder')} inputMode="tel"
                disabled={!!pcEmail.trim()}
                style={{ width: '100%', boxSizing: 'border-box', height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: 'var(--m-ink)', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7)' }} />
            </label>
            {pcGenError && <div style={{ padding: '12px 16px', borderRadius: 20, background: 'var(--m-danger-bg)', color: 'var(--m-danger)', fontSize: 14, fontWeight: 600 }}>{pcGenError}</div>}
          </div>
        )}

        {/* Pre-check Step 4: Describe the job */}
        {step === 4 && mode === 'precheck' && (
          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.65)', lineHeight: 1.5 }}>{tP('dictateInstructions')}</p>
            <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
              <textarea
                value={pcDictateText}
                onChange={e => setPcDictateText(e.target.value)}
                onInput={e => { e.target.style.height = 'auto'; e.target.style.height = `${e.target.scrollHeight}px`; }}
                placeholder={tP('dictateExample')}
                style={{ width: '100%', boxSizing: 'border-box', padding: '16px 60px 16px 16px', borderRadius: 20, border: 0, background: '#fff', fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', lineHeight: 1.6, resize: 'none', outline: 'none', fontFamily: 'inherit', minHeight: 160, maxHeight: 'calc(var(--100vh, 100dvh) - 320px)', overflowY: 'auto', display: 'block' }}
              />
              <button type="button" onClick={() => setPcTriggerCount(c => c + 1)}
                title={t('addRecordingBtn')}
                style={{ position: 'absolute', right: 10, bottom: 10, width: 44, height: 44, border: 0, borderRadius: 22, background: headerBg, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
              </button>
            </div>
            {pcGenError && <div style={{ padding: '12px 16px', borderRadius: 20, background: 'var(--m-danger-bg)', color: 'var(--m-danger)', fontSize: 14, fontWeight: 600 }}>{pcGenError}</div>}
          </div>
        )}

        {/* Pre-check Step 5: Review questions — card stack */}
        {step === 5 && mode === 'precheck' && (() => {
          const q = pcQuestions[pcCurrentQ];
          const total = pcQuestions.length;
          const touchRef = { x: 0 };
          return (
            <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 20 }}>
              <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.65)' }}>{tP('questionsSubtitle')}</p>

              {/* Card */}
              {q && (
                <div
                  onTouchStart={e => { touchRef.x = e.touches[0].clientX; }}
                  onTouchEnd={e => {
                    const dx = e.changedTouches[0].clientX - touchRef.x;
                    if (dx < -40 && pcCurrentQ < total - 1) setPcCurrentQ(i => i + 1);
                    if (dx > 40  && pcCurrentQ > 0)         setPcCurrentQ(i => i - 1);
                  }}
                  style={{ background: '#fff', borderRadius: 24, padding: '24px 20px 20px', display: 'flex', flexDirection: 'column', gap: 16, boxShadow: 'inset 0 1px 0 #fff, 0 20px 40px -16px rgba(0,0,0,0.6), 0 4px 8px -2px rgba(0,0,0,0.3)', minHeight: 180 }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                    <span style={{ flexShrink: 0, width: 32, height: 32, borderRadius: 16, background: '#D1FAF4', color: headerBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 15, fontWeight: 700 }}>{pcCurrentQ + 1}</span>
                    <span style={{ flex: 1, fontSize: 17, fontWeight: 700, color: 'var(--m-ink)', lineHeight: 1.45 }}>{q.text}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 'auto' }}>
                    <button type="button" onClick={() => { setPcEditingQ(q); setPcEditQText(q.text); }}
                      style={{ height: 40, padding: '0 16px', border: 0, borderRadius: 20, background: '#F1F1F3', color: '#0E1116', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                      Szerkesztés
                    </button>
                    <button type="button" onClick={() => handlePcDeleteQuestion(q.id)}
                      style={{ height: 40, padding: '0 16px', border: 0, borderRadius: 20, background: '#FEE2E2', color: '#B91C1C', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
                      {tP('questionDeleteBtn')}
                    </button>
                  </div>
                </div>
              )}

              {/* Arrows + dots */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
                <button type="button" onClick={() => setPcCurrentQ(i => i - 1)} disabled={pcCurrentQ === 0}
                  style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: pcCurrentQ === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: pcCurrentQ === 0 ? 'default' : 'pointer' }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
                </button>
                <div style={{ display: 'flex', gap: 6 }}>
                  {pcQuestions.map((_, i) => (
                    <button key={i} type="button" onClick={() => setPcCurrentQ(i)}
                      style={{ width: i === pcCurrentQ ? 20 : 8, height: 8, borderRadius: 4, border: 0, background: i === pcCurrentQ ? '#fff' : 'rgba(255,255,255,0.3)', cursor: 'pointer', padding: 0, transition: 'all 0.2s' }} />
                  ))}
                </div>
                <button type="button" onClick={() => setPcCurrentQ(i => i + 1)} disabled={pcCurrentQ === total - 1}
                  style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: pcCurrentQ === total - 1 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: pcCurrentQ === total - 1 ? 'default' : 'pointer' }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
                </button>
              </div>
              <span style={{ textAlign: 'center', fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.4)' }}>{pcCurrentQ + 1} / {total}</span>
            </div>
          );
        })()}

        {/* Pre-check Step 6: Send */}
        {step === 6 && mode === 'precheck' && (
          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 20, fontWeight: 700, color: '#fff', lineHeight: 1.3 }}>
              Hogyan szeretnéd elküldeni az előzetes linket?
            </span>

            {/* Email */}
            {pcEmail.trim() && (
              <button type="button" onClick={handlePcSendEmail} disabled={pcEmailSending || pcEmailSent}
                style={{ width: '100%', boxSizing: 'border-box', padding: '16px 20px', border: 0, borderRadius: 24, background: pcEmailSent ? 'rgba(255,255,255,0.1)' : '#fff', color: pcEmailSent ? 'rgba(255,255,255,0.7)' : 'var(--m-ink)', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 14, cursor: (pcEmailSending || pcEmailSent) ? 'default' : 'pointer', boxShadow: pcEmailSent ? 'none' : 'inset 0 1px 0 #fff, 0 10px 20px -12px rgba(0,0,0,0.5)' }}>
                <span style={{ flexShrink: 0, width: 48, height: 48, borderRadius: 24, background: pcEmailSent ? 'rgba(255,255,255,0.15)' : `${headerBg}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {pcEmailSent
                    ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={headerBg} strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>
                    : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={headerBg} strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                  }
                </span>
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 16, fontWeight: 700 }}>{pcEmailSent ? tP('emailSent') : tP('sendEmailLabel')}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: pcEmailSent ? 'rgba(255,255,255,0.5)' : '#5A5F68', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pcEmail}</span>
                </span>
                {pcEmailSending && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0, animation: 'spin 1s linear infinite' }} aria-hidden="true"><path d="M21 12a9 9 0 11-6.219-8.56"/></svg>}
              </button>
            )}

            {/* Copy link */}
            <button type="button" onClick={handlePcCopyLink}
              style={{ width: '100%', boxSizing: 'border-box', padding: '16px 20px', border: 0, borderRadius: 24, background: pcLinkCopied ? 'rgba(255,255,255,0.1)' : '#fff', color: pcLinkCopied ? 'rgba(255,255,255,0.7)' : 'var(--m-ink)', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer', boxShadow: pcLinkCopied ? 'none' : 'inset 0 1px 0 #fff, 0 10px 20px -12px rgba(0,0,0,0.5)' }}>
              <span style={{ flexShrink: 0, width: 48, height: 48, borderRadius: 24, background: pcLinkCopied ? 'rgba(255,255,255,0.15)' : `${headerBg}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {pcLinkCopied
                  ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={headerBg} strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>
                  : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={headerBg} strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
                }
              </span>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{pcLinkCopied ? tP('sendLinkCopied') : tP('sendCopyLink')}</span>
            </button>
          </div>
        )}

        {/* Step 4: AI voice recordings */}
        {step === 4 && mode === 'ai' && (
          <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {voiceNotes.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '48px 0 32px', gap: 16 }}>
                <div style={{ width: 80, height: 80, borderRadius: 40, background: headerBg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
                </div>
                <span style={{ fontSize: 20, fontWeight: 700, color: '#fff', textAlign: 'center' }}>{t('voiceNotesEmpty')}</span>
                <span style={{ fontSize: 15, fontWeight: 500, color: 'rgba(255,255,255,0.65)', textAlign: 'center', lineHeight: 1.5, maxWidth: 280 }}>{t('voiceNotesEmptySub')}</span>
              </div>
            ) : (
              voiceNotes.map((note, i) => (
                <button key={note.id} type="button"
                  onClick={() => { setEditingNote(note); setEditText(note.text); }}
                  style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '16px', border: 0, borderRadius: 24, background: '#fff', color: 'var(--m-ink)', textAlign: 'left', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)', cursor: 'pointer', width: '100%', boxSizing: 'border-box' }}>
                  <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 22, background: '#D1FAF4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={headerBg} strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
                  </span>
                  <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                    <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 16, fontWeight: 700 }}>{t('recordingLabel', { n: i + 1 })}</span>
                    <span style={{ fontSize: 14, fontWeight: 500, color: '#4A4F57', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{note.text}</span>
                  </span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C9C5BA" strokeWidth="2.2" strokeLinecap="round" style={{ flexShrink: 0, marginTop: 4 }} aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
                </button>
              ))
            )}

            {/* Add recording button */}
            <button type="button" onClick={() => setTriggerCount(c => c + 1)}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '18px', border: '2px dashed rgba(2,132,199,0.6)', borderRadius: 24, background: 'rgba(2,132,199,0.12)', color: '#fff', cursor: 'pointer', boxSizing: 'border-box' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#93C5FD" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
              <span style={{ fontSize: 16, fontWeight: 700, color: '#fff' }}>{t('addRecordingBtn')}</span>
            </button>

            {genError && (
              <div style={{ padding: '12px 16px', borderRadius: 20, background: 'var(--m-danger-bg)', color: 'var(--m-danger)', fontSize: 14, fontWeight: 600 }}>{genError}</div>
            )}
          </div>
        )}
      </div>

      {/* AudioRecorder for AI step 4 */}
      {step === 4 && mode === 'ai' && (
        <AudioRecorder
          hideTriggerButton
          externalTrigger={triggerCount}
          onTranscript={handleAddRecording}
          onError={(msg) => setGenError(msg)}
        />
      )}

      {/* AudioRecorder for pre-check step 4 */}
      {step === 4 && mode === 'precheck' && (
        <AudioRecorder
          hideTriggerButton
          externalTrigger={pcTriggerCount}
          onTranscript={handlePcAddVoice}
          onError={(msg) => setPcGenError(msg)}
        />
      )}

      {/* Pre-check generating overlay */}
      {pcGenerating && (
        <Sheet ariaLabel={tP('generatingQuestions')} height="88svh" zIndex={300}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, padding: '0 24px' }}>
            <div style={{ position: 'relative', width: 100, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'rgba(2,132,199,0.15)', animation: 'ai-ring 1.6s ease-in-out infinite' }} />
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: '#0284C7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M15 4V2m0 2a7 7 0 010 14m0-14H9m6 14H9m6 0v2m-6-2v2m-6-9h2m14 0h2M5.6 6.4l1.4 1.4m9.6-1.4l-1.4 1.4M5.6 17.6l1.4-1.4m9.6 1.4l-1.4-1.4"/></svg>
              </div>
            </div>
            <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 24, fontWeight: 700, color: 'var(--m-ink)', textAlign: 'center' }}>{tP('generatingQuestions')}</span>
          </div>
          <style>{`@keyframes ai-ring { 0%,100%{transform:scale(1);opacity:.6} 50%{transform:scale(1.35);opacity:.15} }`}</style>
        </Sheet>
      )}

      {/* Pre-check question edit sheet */}
      {pcEditingQ && (
        <Sheet
          onClose={() => setPcEditingQ(null)}
          title="Kérdés szerkesztése"
          footer={
            <div style={{ display: 'flex', gap: 10, width: '100%' }}>
              <button type="button" onClick={() => setPcEditingQ(null)}
                style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: 'var(--m-ink)', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
                {tc('cancel')}
              </button>
              <button type="button" onClick={handlePcSaveEditQ} disabled={!pcEditQText.trim()}
                style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', opacity: pcEditQText.trim() ? 1 : 0.4 }}>
                {tc('save')}
              </button>
            </div>
          }
        >
          <textarea
            value={pcEditQText}
            onChange={e => setPcEditQText(e.target.value)}
            autoFocus
            rows={4}
            style={{ width: '100%', flex: 1, boxSizing: 'border-box', padding: '14px 16px', borderRadius: 20, border: '1.5px solid #E5E2DB', fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', lineHeight: 1.6, resize: 'none', outline: 'none', fontFamily: 'inherit', background: '#FAFAF8' }}
          />
        </Sheet>
      )}

      {/* AI generating overlay — non-dismissable */}
      {generating && (
        <Sheet ariaLabel={t('generating')} height="88svh" zIndex={300}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, padding: '0 24px' }}>
            {/* Pulsing mic ring */}
            <div style={{ position: 'relative', width: 100, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: `${headerBg}22`, animation: 'ai-ring 1.6s ease-in-out infinite' }} />
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: headerBg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M15 4V2m0 2a7 7 0 010 14m0-14H9m6 14H9m6 0v2m-6-2v2m-6-9h2m14 0h2M5.6 6.4l1.4 1.4m9.6-1.4l-1.4 1.4M5.6 17.6l1.4-1.4m9.6 1.4l-1.4-1.4"/></svg>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 26, fontWeight: 700, color: 'var(--m-ink)', lineHeight: 1.1 }}>
                {t('generating')}
              </span>
              <span style={{ fontSize: 15, fontWeight: 500, color: '#5A5F68', lineHeight: 1.5, maxWidth: 280 }}>
                {t('generatingHint')}
              </span>
            </div>
          </div>
          <style>{`@keyframes ai-ring { 0%,100%{transform:scale(1);opacity:.6} 50%{transform:scale(1.35);opacity:.15} }`}</style>
        </Sheet>
      )}

      {/* Edit recording modal */}
      {editingNote && (
        <Sheet
          onClose={() => setEditingNote(null)}
          ariaLabel={t('editRecordingTitle')}
          title={t('editRecordingTitle')}
          height="92svh"
          footer={
            <div style={{ display: 'flex', gap: 10, width: '100%' }}>
              <button type="button" onClick={() => handleDeleteNote(editingNote.id)} aria-label={t('deleteRecording')}
                style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>
              </button>
              <button type="button" onClick={handleSaveEdit}
                style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer' }}>
                {tc('save')}
              </button>
            </div>
          }
        >
          <textarea
            value={editText}
            onChange={e => setEditText(e.target.value)}
            style={{ width: '100%', flex: 1, boxSizing: 'border-box', padding: '14px 16px', borderRadius: 20, border: '1.5px solid #E5E2DB', fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', lineHeight: 1.6, resize: 'none', outline: 'none', fontFamily: 'inherit', background: '#FAFAF8' }}
          />
        </Sheet>
      )}

      {/* Sticky bottom bar */}
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 20, boxSizing: 'border-box', padding: `28px 16px calc(18px + env(safe-area-inset-bottom))`, background: `linear-gradient(to top, ${headerDeep} 65%, rgba(0,0,0,0))`, display: 'flex', gap: 10 }}>
        {step > 1 && !(step === 6 && mode === 'precheck') && step < 4 && (
          <button onClick={() => {
            if (step === 3 && mode === 'precheck') { setStep(1); }
            else if (step === 3) { setStep(2); setMode(null); setSourceSurveyId(null); }
            else { setStep(step - 1); }
          }} aria-label={t('backTo')}
            style={{ flexShrink: 0, width: 60, height: 60, border: 0, borderRadius: 30, background: '#fff', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 22px -10px rgba(14,17,22,0.4)', cursor: 'pointer' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
          </button>
        )}
        {/* Pre-check back buttons for steps 4-5 */}
        {mode === 'precheck' && step >= 4 && step <= 5 && (
          <button onClick={() => setStep(step - 1)} aria-label={t('backTo')}
            style={{ flexShrink: 0, width: 60, height: 60, border: 0, borderRadius: 30, background: '#fff', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 22px -10px rgba(14,17,22,0.4)', cursor: 'pointer' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
          </button>
        )}

        {/* Step 1 & 2: continue button */}
        {step < 3 && (
          <button
            onClick={() => setStep(step === 1 && mode === 'precheck' ? 3 : step + 1)}
            disabled={saving}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.6)', cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.7 : 1 }}>
            {t('continueBtn')}
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        )}

        {/* Step 3 blank: submit */}
        {step === 3 && mode === 'blank' && (
          <button onClick={handleSubmitBlank} disabled={saving}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.6)', cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.7 : 1 }}>
            {saving ? tS('saving') : t('startSurvey')}
            {!saving && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
          </button>
        )}

        {/* Step 3 AI: advance to voice screen */}
        {step === 3 && mode === 'ai' && (
          <button onClick={handleSubmitAI} disabled={saving}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.6)', cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.7 : 1 }}>
            {saving ? tS('saving') : t('continueBtn')}
            {!saving && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
          </button>
        )}

        {/* Step 3 duplicate: duplicate button */}
        {step === 3 && mode === 'duplicate' && (
          <button onClick={handleDuplicate} disabled={saving || !sourceSurveyId}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.6)', cursor: (saving || !sourceSurveyId) ? 'default' : 'pointer', opacity: (saving || !sourceSurveyId) ? 0.5 : 1 }}>
            {saving ? tS('saving') : tS('duplicateBtn')}
            {!saving && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
          </button>
        )}

        {/* Step 4 AI: skip + generate */}
        {step === 4 && mode === 'ai' && (
          <>
            <button
              onClick={() => router.push(isDemoMode ? `/demo/felmeres/${aiSurveyId}` : `/felmeres/${aiSurveyId}`)}
              style={{ flexShrink: 0, height: 60, padding: '0 18px', border: 0, borderRadius: 30, background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
              {t('skipAI')}
            </button>
            <button onClick={handleGenerate} disabled={generating}
              style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.6)', cursor: generating ? 'default' : 'pointer', opacity: generating ? 0.7 : 1 }}>
              {generating ? t('generating') : t('generateBtn')}
              {!generating && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
            </button>
          </>
        )}

        {/* Pre-check step 3: Save contact & advance */}
        {step === 3 && mode === 'precheck' && (
          <button onClick={handlePcCreateAndAdvance} disabled={saving || !pcTitle.trim() || (!pcEmail.trim() && !pcPhone.trim())}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.6)', cursor: 'pointer', opacity: (saving || !pcTitle.trim() || (!pcEmail.trim() && !pcPhone.trim())) ? 0.4 : 1 }}>
            {saving ? tS('saving') : t('continueBtn')}
            {!saving && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
          </button>
        )}

        {/* Pre-check step 4: Generate questions */}
        {step === 4 && mode === 'precheck' && (
          <button onClick={handlePcGenerate} disabled={pcGenerating || !pcDictateText.trim()}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.6)', cursor: (pcGenerating || !pcDictateText.trim()) ? 'default' : 'pointer', opacity: (pcGenerating || !pcDictateText.trim()) ? 0.5 : 1 }}>
            {pcGenerating ? tP('generatingQuestions') : tP('generateBtn')}
            {!pcGenerating && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
          </button>
        )}

        {/* Pre-check step 5: Approve questions → advance to send step */}
        {step === 5 && mode === 'precheck' && (
          <button onClick={handlePcAdvanceToSend} disabled={pcSending || pcQuestions.length === 0}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.6)', cursor: (pcSending || pcQuestions.length === 0) ? 'default' : 'pointer', opacity: (pcSending || pcQuestions.length === 0) ? 0.5 : 1 }}>
            {pcSending ? tS('saving') : t('continueBtn')}
            {!pcSending && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
          </button>
        )}

        {/* Pre-check step 6: Done */}
        {step === 6 && mode === 'precheck' && (
          <button onClick={() => router.push(p('/felmeres'))}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: headerBg, color: '#fff', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.6)', cursor: 'pointer' }}>
            {tc('close')}
          </button>
        )}
      </div>

      {clientSheet && (
        <QuickClientSheet
          accentColor={headerBg}
          createClient={createClient}
          onCreated={(client) => { setClientId(client.id); setClientSheet(false); }}
          onClose={() => setClientSheet(false)}
        />
      )}
    </div>
  );
}
