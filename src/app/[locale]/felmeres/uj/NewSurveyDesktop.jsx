'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Link as LocaleLink } from '@/navigation';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import useClientRights from '@/hooks/useClientRights';
import ClientOwnerOnly from '@/components/ClientOwnerOnly';
import { useApp } from '@/context/AppContext';
import Modal from '@/components/Modal';
import UpgradeModal from '@/components/UpgradeModal';
import ErrorBanner from '@/components/ErrorBanner';
import { ArrowLeft, Loader2, Plus, User, Users, ChevronDown, MapPin, Search, Copy, Wand2 } from 'lucide-react';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';
import PageSpinner from '@/components/PageSpinner';
import CollectiveSelector from '@/components/CollectiveSelector';
import ClientSelect from '@/components/ClientSelect';
import WorkspacePicker from '@/components/mobile/WorkspacePicker';
import SharingBanner from '@/components/mobile/SharingBanner';
import RoomChips from '@/components/mobile/RoomChips';
import useMobile from '@/hooks/useMobile';
import { formatDate } from '@/lib/constants';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';
import { LIMIT } from '@/lib/textLimits';
import AiDescribeStep from './AiDescribeStep';
import { apiFetch } from '@/lib/apiFetch';

function NewClientModal({ isOpen, onClose, onCreate }) {
  const t = useTranslations('surveys');
  const tc = useTranslations('common');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gdpr, setGdpr] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const reset = () => { setName(''); setPhone(''); setEmail(''); setAddress(''); setGdpr(false); setError(''); };
  const handleClose = () => { reset(); onClose(); };
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setError(t('newClientNameRequired')); return; }
    setSaving(true);
    try {
      await onCreate({ name: name.trim(), phone: phone.trim(), email: email.trim(), address: address.trim(), gdprConsent: gdpr });
      reset();
    } catch (err) {
      setError(err.message || t('newClientCreateError'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={t('newClientTitle')}>
      <ErrorBanner message={error} style={{ marginBottom: '0.85rem' }} />
      <form onSubmit={handleSubmit}>
        <div className="form-group"><label className="form-label">{t('newClientNameLabel')}</label><input maxLength={LIMIT.name} type="text" className="form-control" required autoFocus value={name} onChange={e => setName(e.target.value)} placeholder={t('newClientNamePlaceholder')} /></div>
        <div className="grid-2col">
          <div className="form-group" style={{ margin: 0 }}><label className="form-label">{t('newClientPhoneLabel')}</label><input maxLength={LIMIT.phone} type="tel" className="form-control" value={phone} onChange={e => setPhone(e.target.value)} /></div>
          <div className="form-group" style={{ margin: 0 }}><label className="form-label">{t('newClientEmailLabel')}</label><input maxLength={LIMIT.email} type="email" className="form-control" required value={email} onChange={e => setEmail(e.target.value)} /></div>
        </div>
        <div className="form-group" style={{ marginTop: '0.75rem' }}><label className="form-label">{t('newClientAddressLabel')}</label><input maxLength={LIMIT.address} type="text" className="form-control" value={address} onChange={e => setAddress(e.target.value)} /></div>
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', padding: '0.65rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', border: `1px solid ${gdpr ? 'var(--success-border)' : 'var(--border-subtle)'}`, cursor: 'pointer', margin: '0.75rem 0' }}>
          <input type="checkbox" checked={gdpr} onChange={e => setGdpr(e.target.checked)} style={{ marginTop: '0.15rem', flexShrink: 0, accentColor: 'var(--accent)', width: 14, height: 14 }} />
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>{t('newClientGdprText')} <span style={{ color: 'var(--danger-text)', fontWeight: 700 }}>*</span></span>
        </label>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleClose}>{tc('cancel')}</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !gdpr}>{saving ? <><Loader2 size={13} className="animate-spin" />{tc('creating')}</> : tc('create')}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function NewSurveyPage() {
  const router = useRouter();
  const isMobile = useMobile();
  const t = useTranslations('surveys');
  const tc = useTranslations('common');
  const { clients, loading, createSurvey, createClient, currentUser, isDemoMode, effectiveCollectives, activeCollectiveId, setActiveContext } = useApp();
  const navPrefix = isDemoMode ? '/demo' : '';
  const AppLink = isDemoMode ? Link : LocaleLink;

  // Steps: 1=workspace (if has collectives), 2=option picker, 3=form/duplicate picker
  // Opened from a project card's "+": straight to the form, with workspace, name and client filled in
  const searchParams = useSearchParams();
  const fromCard = searchParams.get('from') === 'card';
  const ws = searchParams.get('ws');
  const [mobileStep, setMobileStep] = useState(fromCard ? 3 : 1);
  const [mode, setMode] = useState(fromCard ? 'blank' : null); // 'blank' | 'duplicate'
  const [collectiveId, setCollectiveId] = useState(ws && ws !== 'personal' ? ws : null);

  // Form state (blank mode)
  const [title, setTitle] = useState(() => searchParams.get('title') || '');
  const [clientId, setClientId] = useState(() => searchParams.get('client') || '');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [rooms, setRooms] = useState([]);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showNewClientModal, setShowNewClientModal] = useState(false);
  const [upgradeModal, setUpgradeModal] = useState(null);
  const [upgradeGate, setUpgradeGate] = useState(false);

  // Duplicate mode state — grouped by workspace
  const [dupGroups, setDupGroups] = useState([]); // { id, name, surveys, colors }[]
  const [dupExpanded, setDupExpanded] = useState({}); // { [groupId]: boolean }
  const [dupLoading, setDupLoading] = useState(false);
  const [dupSearch, setDupSearch] = useState('');
  const [sourceSurveyId, setSourceSurveyId] = useState(null);

  // AI mode: the created survey, waiting for its description
  const [aiSurveyId, setAiSurveyId] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiUpgrade, setAiUpgrade] = useState(false);
  const { allowed: canUseAI } = useFeatureGate('ai_prompts', { inCollective: false });

  const { allowed: canCreateHere, upgradeTarget } = useFeatureGate('document_create', {
    inCollective: !!collectiveId,
  });

  if (loading) return <PageSpinner />;
  if (!currentUser) return <div className="container" style={{ paddingTop: '3rem', textAlign: 'center', color: 'var(--danger-text)' }}>{t('unauthorized')}</div>;

  const collectives = (effectiveCollectives || []).map(c => ({ id: c.collective_id, name: c.name, role: c.role }));
  const selectedCollective = collectives.find(c => c.id === collectiveId);
  const canSetClient = useClientRights(collectiveId, setClientId);
  const isContributorCollective = !!(collectiveId && selectedCollective?.role !== 'owner');

  const handleClientCreated = async ({ name, phone, email, address, gdprConsent }) => {
    const newClient = await createClient({ name, phone, email, address, gdprConsent, entityId: collectiveId });
    setClientId(newClient.id);
    setShowNewClientModal(false);
  };

  const loadDupSurveys = async () => {
    setDupLoading(true);
    try {
      if (isDemoMode) {
        const { surveys: ctxSurveys } = { surveys: [] }; // demo has no real surveys here
        setDupGroups([]);
        return;
      }
      const [personalRes, ...colReses] = await Promise.all([
        apiFetch('/api/surveys/for-offer-template'),
        ...collectives.map(col => apiFetch(`/api/surveys/for-offer-template?collective_id=${col.id}`)),
      ]);
      const personalData = personalRes.ok ? await personalRes.json() : { surveys: [] };
      const personalSurveys = (personalData.surveys || []).filter(s => !s.collective_id);
      const groups = [];
      if (personalSurveys.length) {
        groups.push({ id: 'personal', name: t('personalLabel'), surveys: personalSurveys, colors: PERSONAL_COLOR });
      }
      for (let i = 0; i < collectives.length; i++) {
        const col = collectives[i];
        const data = colReses[i].ok ? await colReses[i].json() : { surveys: [] };
        const colSurveys = (data.surveys || []).filter(s => s.collective_id === col.id);
        if (colSurveys.length) {
          groups.push({ id: col.id, name: col.name, surveys: colSurveys, colors: podColor(col.id) });
        }
      }
      setDupGroups(groups);
      setDupExpanded(Object.fromEntries(groups.map((g, i) => [g.id, i === 0])));
    } finally {
      setDupLoading(false);
    }
  };

  const handleSelectMode = (selectedMode) => {
    setMode(selectedMode);
    if (selectedMode === 'duplicate') loadDupSurveys();
    setMobileStep(3);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) { setError(t('titleRequired')); return; }
    setIsSubmitting(true);
    try {
      const survey = await createSurvey({ title: title.trim(), notes: notes.trim(), date: date || null, location: location.trim(), clientId, collectiveId: isContributorCollective ? null : collectiveId,
        jobId: searchParams.get('job') || undefined, preCheckId: searchParams.get('precheck') || undefined });
      if (isContributorCollective) {
        await apiFetch('/api/transfer-requests', { quiet: true,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ document_type: 'survey', document_id: survey.id, collective_id: collectiveId }),
        });
      }
      if (mode === 'ai') { setAiSurveyId(survey.id); setIsSubmitting(false); return; }
      const targetCollective = isContributorCollective ? null : collectiveId;
      if (targetCollective !== activeCollectiveId) setActiveContext(targetCollective);
      router.push(`${navPrefix}/felmeres/${survey.id}`);
    } catch (err) {
      if (err.code === 'LIMIT_REACHED') { setUpgradeModal({ docType: err.docType }); setIsSubmitting(false); return; }
      setError(err.message || t('saveError'));
      setIsSubmitting(false);
    }
  };

  const handleDuplicate = async () => {
    if (!sourceSurveyId) return;
    setIsSubmitting(true);
    try {
    setError('');
    try {
      const sourceTitle = dupGroups.flatMap(g => g.surveys).find(s => s.id === sourceSurveyId)?.title || '';
      const title = sourceTitle ? `${sourceTitle}_${t('duplicateTitleSuffix')}` : undefined;
      const res = await apiFetch(`/api/surveys/${sourceSurveyId}/duplicate`, { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collective_id: isContributorCollective ? null : collectiveId, ...(title && { title }) }),
      });
      if (!res.ok) {
        const { error: errMsg, code, docType } = await res.json().catch(() => ({}));
        if (code === 'LIMIT_REACHED') { setUpgradeModal({ docType }); setIsSubmitting(false); return; }
        setError(errMsg || t('saveError'));
        setIsSubmitting(false);
        return;
      }
      const { survey } = await res.json();
      const targetCollective = isContributorCollective ? null : collectiveId;
      if (targetCollective !== activeCollectiveId) setActiveContext(targetCollective);
      router.push(`${navPrefix}/felmeres/${survey.id}`);
    } catch (err) {
      setError(err.message || t('saveError'));
      setIsSubmitting(false);
    }
    } finally {
      setIsSubmitting(false);
    }
  };

  const openCreatedSurvey = () => {
    const targetCollective = isContributorCollective ? null : collectiveId;
    if (targetCollective !== activeCollectiveId) setActiveContext(targetCollective);
    router.push(`${navPrefix}/felmeres/${aiSurveyId}`);
  };

  const selectedClient = clients.find(c => c.id === clientId);

  // ── Step 1: Workspace picker (only if has collectives) ──
  if (collectives.length > 0 && mobileStep === 1) {
    return (
      <>
        <WorkspacePicker
          collectives={collectives}
          selected={collectiveId}
          onChange={(id) => { setCollectiveId(id); setUpgradeGate(false); }}
          onClose={() => router.back()}
          onNext={() => {
            if (!canCreateHere) { setUpgradeGate(true); return; }
            setMobileStep(2);
          }}
          docType="survey"
        />
        {upgradeGate && (
          <div style={{ position: 'fixed', bottom: 100, left: '50%', transform: 'translateX(-50%)', zIndex: 200 }}>
            <UpgradePrompt target={upgradeTarget || 'premium'} variant="inline" />
          </div>
        )}
      </>
    );
  }

  // ── Desktop overlay (steps 2 and 3) ──
  if (!isMobile) {
    // For no-collectives users: mobileStep stays 1 but we display as option step
    const isOptionStep = mobileStep === 2 || (collectives.length === 0 && mobileStep === 1);
    const isFormStep = !isOptionStep;

    const totalSteps = collectives.length > 0 ? 3 : 2;
    const currentStepDisplay = collectives.length > 0 ? mobileStep : (isOptionStep ? 1 : 2);

    const handleBack = () => {
      // The survey exists already: leaving opens it
      if (aiSurveyId) { if (!aiBusy) openCreatedSurvey(); return; }
      if (isFormStep) { setMobileStep(collectives.length > 0 ? 2 : 1); setMode(null); setSourceSurveyId(null); return; }
      if (collectives.length > 0) { setMobileStep(1); return; }
      router.back();
    };

    // Duplicate survey list (filtered)
    const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const filteredDupSurveys = dupSearch
      ? dupSurveys.filter(s => norm(s.title).includes(norm(dupSearch)) || norm(s.location || '').includes(norm(dupSearch)))
      : dupSurveys;

    return (
      <>
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
          onClick={handleBack}
        >
          <div
            style={{ background: 'var(--bg-base)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: 480, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 64px rgba(15,23,42,0.22)', overflow: 'hidden' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Top bar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', height: 64, flexShrink: 0 }}>
              <button type="button" onClick={handleBack}
                style={{ width: 48, height: 48, borderRadius: '50%', background: 'var(--bg-subtle)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ArrowLeft size={22} color="#0f172a" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <span style={{ fontSize: 15, fontWeight: 600, color: '#64748b' }}>
                {currentStepDisplay} / {totalSteps}
              </span>
            </div>

            {/* ── Option picker step ── */}
            {isOptionStep && (
              <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px 24px' }}>
                <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.025em', lineHeight: '30px', marginBottom: 6 }}>
                  {t('createOptionTitle')}
                </h1>
                <p style={{ fontSize: 15, fontWeight: 500, color: '#475569', marginBottom: 24, lineHeight: '22px' }}>
                  {selectedCollective ? selectedCollective.name : t('desktop.workspacePersonal')}
                </p>

                {!canCreateHere && (
                  <div style={{ marginBottom: 16 }}>
                    <UpgradePrompt target={upgradeTarget || 'premium'} variant="inline" />
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {/* Blank */}
                  <button type="button" onClick={() => handleSelectMode('blank')}
                    style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px', borderRadius: 16, background: '#fff', border: '1.5px solid #E2E8F0', cursor: 'pointer', textAlign: 'left', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
                    <span style={{ width: 44, height: 44, borderRadius: 12, background: '#F0FDF4', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Plus size={22} color="#16a34a" />
                    </span>
                    <span style={{ flex: 1 }}>
                      <span style={{ display: 'block', fontWeight: 700, fontSize: 15, color: '#0f172a' }}>{t('createOptionBlank')}</span>
                      <span style={{ display: 'block', fontSize: 13, color: '#64748b', marginTop: 2 }}>{t('createOptionBlankDesc')}</span>
                    </span>
                  </button>

                  {/* Duplicate */}
                  <button type="button" onClick={() => handleSelectMode('duplicate')}
                    style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px', borderRadius: 16, background: '#fff', border: '1.5px solid #E2E8F0', cursor: 'pointer', textAlign: 'left', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
                    <span style={{ width: 44, height: 44, borderRadius: 12, background: '#EDE7FB', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Copy size={20} color="#6D3FD1" />
                    </span>
                    <span style={{ flex: 1 }}>
                      <span style={{ display: 'block', fontWeight: 700, fontSize: 15, color: '#0f172a' }}>{t('createOptionDuplicate')}</span>
                      <span style={{ display: 'block', fontSize: 13, color: '#64748b', marginTop: 2 }}>{t('createOptionDuplicateDesc')}</span>
                    </span>
                  </button>

                  {/* AI */}
                  <button type="button" onClick={() => (canUseAI ? handleSelectMode('ai') : setAiUpgrade(true))}
                    style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px', borderRadius: 16, background: '#fff', border: '1.5px solid #E2E8F0', cursor: 'pointer', textAlign: 'left', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
                    <span style={{ width: 44, height: 44, borderRadius: 12, background: '#FFF7ED', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Wand2 size={20} color="#EA580C" />
                    </span>
                    <span style={{ flex: 1 }}>
                      <span style={{ display: 'block', fontWeight: 700, fontSize: 15, color: '#0f172a' }}>{t('createOptionAI')}</span>
                      <span style={{ display: 'block', fontSize: 13, color: '#64748b', marginTop: 2 }}>{t('createOptionAIDesc')}</span>
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* ── Form step (blank mode) ── */}
            {aiSurveyId && <AiDescribeStep surveyId={aiSurveyId} onDone={openCreatedSurvey} onBusyChange={setAiBusy} />}

            {isFormStep && !aiSurveyId && (mode === 'blank' || mode === 'ai') && (
              <>
                <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px 24px' }}>
                  <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.025em', lineHeight: '30px', marginBottom: 6 }}>
                    {t('new')}
                  </h1>
                  <p style={{ fontSize: 15, fontWeight: 500, color: '#475569', marginBottom: 24, lineHeight: '22px' }}>
                    {selectedCollective ? selectedCollective.name : t('desktop.workspacePersonal')}
                  </p>

                  {selectedCollective && (
                    <div style={{ marginBottom: 16 }}>
                      <SharingBanner collectiveName={selectedCollective.name} />
                    </div>
                  )}

                  {error && (
                    <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', padding: '0.6rem 0.85rem', borderRadius: 'var(--radius-md)', fontSize: '0.825rem', marginBottom: '1rem' }}>
                      {error}
                    </div>
                  )}

                  <form id="new-survey-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }} htmlFor="sv-title">{t('titleLabel')}</label>
                      <input maxLength={LIMIT.name} id="sv-title" type="text" className="dk-input" required autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder={t('titlePlaceholder')} />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }} htmlFor="sv-location">{t('locationLabel')}</label>
                      <div style={{ position: 'relative' }}>
                        <MapPin size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#64748b', pointerEvents: 'none' }} aria-hidden="true" />
                        <input maxLength={LIMIT.address} id="sv-location" type="text" className="dk-input" style={{ paddingLeft: 42 }} value={location} onChange={e => setLocation(e.target.value)} placeholder={t('locationPlaceholder')} />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>{t('clientLabel')}</label>
                      {canSetClient ? (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <ClientSelect value={clientId} onChange={e => setClientId(e.target.value)} clients={clients} style={{ flex: 1 }} className="dk-input" />
                        <button type="button" onClick={() => setShowNewClientModal(true)}
                          style={{ width: 46, height: 46, borderRadius: 23, border: 0, background: '#2563EB', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                          <Plus size={20} aria-hidden="true" />
                        </button>
                      </div>
                      ) : <ClientOwnerOnly />}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 80 }}>
                      <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)', display: 'block' }}>{t('roomsLabel')}</label>
                      <RoomChips selected={rooms} onChange={setRooms} />
                    </div>
                  </form>
                </div>

                <div style={{ padding: '0 16px 24px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {!canCreateHere && <UpgradePrompt target={upgradeTarget || 'premium'} variant="inline" />}
                  <button type="submit" form="new-survey-form" disabled={isSubmitting || !title.trim() || !canCreateHere}
                    style={{ width: '100%', height: 56, borderRadius: 999, background: '#0f172a', border: 'none', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', opacity: (!title.trim() || isSubmitting || !canCreateHere) ? 0.5 : 1 }}>
                    {isSubmitting ? t('saving') : t('createSurvey')}
                  </button>
                </div>
              </>
            )}

            {/* ── Duplicate picker step — workspace pods ── */}
            {isFormStep && mode === 'duplicate' && (
              <>
                <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px 16px' }}>
                  <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.025em', lineHeight: '30px', marginBottom: 6 }}>
                    {t('duplicatePickTitle')}
                  </h1>
                  <p style={{ fontSize: 15, fontWeight: 500, color: '#475569', marginBottom: 14, lineHeight: '22px' }}>
                    {t('createOptionDuplicateDesc')}
                  </p>

                  {error && (
                    <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', padding: '0.6rem 0.85rem', borderRadius: 'var(--radius-md)', fontSize: '0.825rem', marginBottom: '0.75rem' }}>
                      {error}
                    </div>
                  )}

                  <div style={{ position: 'relative', marginBottom: 14 }}>
                    <Search size={15} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#64748b', pointerEvents: 'none' }} />
                    <input maxLength={LIMIT.search} type="text" className="dk-input" style={{ paddingLeft: 42 }} placeholder={t('duplicateSearch')} value={dupSearch} onChange={e => setDupSearch(e.target.value)} disabled={dupLoading} />
                  </div>

                  {dupLoading ? (
                    <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748b', fontSize: 14 }}>{t('saving')}</div>
                  ) : dupGroups.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748b', fontSize: 14 }}>{t('duplicateEmpty')}</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 80 }}>
                      {dupGroups.map(group => {
                        const dNorm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
                        const matched = dupSearch
                          ? group.surveys.filter(s => dNorm(s.title).includes(dNorm(dupSearch)) || dNorm(s.location || '').includes(dNorm(dupSearch)))
                          : group.surveys;
                        if (matched.length === 0) return null;
                        const isExpanded = dupSearch ? true : dupExpanded[group.id] !== false;
                        return (
                          <div key={group.id} style={{ borderRadius: 16, overflow: 'hidden', border: '1px solid #E2E8F0' }}>
                            <button type="button"
                              onClick={() => !dupSearch && setDupExpanded(prev => Object.fromEntries(Object.keys(prev).map(k => [k, k === group.id ? !prev[k] : false])))}
                              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: group.colors.deep || '#15181E', border: 0, cursor: dupSearch ? 'default' : 'pointer', textAlign: 'left' }}>
                              <span style={{ width: 10, height: 10, borderRadius: 5, background: group.colors.bg || '#2A2F3A', flexShrink: 0 }} />
                              <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '0.03em' }}>{group.name}</span>
                              <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.45)', marginRight: 4 }}>{matched.length}</span>
                              {!dupSearch && (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" strokeLinecap="round"
                                  style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                                  <path d="M6 9l6 6 6-6"/>
                                </svg>
                              )}
                            </button>
                            <div style={{ display: 'grid', gridTemplateRows: isExpanded ? '1fr' : '0fr', transition: 'grid-template-rows 0.25s ease' }}>
                              <div style={{ overflow: 'hidden' }}>
                                {matched.map(s => {
                                  const isSelected = s.id === sourceSurveyId;
                                  return (
                                    <button key={s.id} type="button" onClick={() => setSourceSurveyId(s.id)}
                                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: isSelected ? '#EDE7FB' : '#fff', border: 0, borderTop: '1px solid #F0F0F2', cursor: 'pointer', textAlign: 'left' }}>
                                      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
                                        <span style={{ fontWeight: 700, fontSize: 14, color: isSelected ? '#6D3FD1' : '#0f172a' }}>{s.title}</span>
                                        {(s.location || s.date) && (
                                          <span style={{ fontSize: 12, color: isSelected ? '#6D3FD1' : '#64748b', opacity: 0.85 }}>
                                            {[s.location, s.date ? formatDate(s.date) : null].filter(Boolean).join(' · ')}
                                          </span>
                                        )}
                                      </span>
                                      {isSelected && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6D3FD1" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div style={{ padding: '0 16px 24px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {!canCreateHere && <UpgradePrompt target={upgradeTarget || 'premium'} variant="inline" />}
                  <button type="button" onClick={handleDuplicate} disabled={isSubmitting || !sourceSurveyId || !canCreateHere}
                    style={{ width: '100%', height: 56, borderRadius: 999, background: '#6D3FD1', border: 'none', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: (!sourceSurveyId || isSubmitting || !canCreateHere) ? 0.5 : 1 }}>
                    {isSubmitting ? <><Loader2 size={18} className="animate-spin" />{t('saving')}</> : <><Copy size={18} />{t('duplicateBtn')}</>}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <NewClientModal isOpen={showNewClientModal} onClose={() => setShowNewClientModal(false)} onCreate={handleClientCreated} />
        <UpgradeModal isOpen={!!upgradeModal} onClose={() => setUpgradeModal(null)} docType={upgradeModal?.docType} />
        <UpgradePrompt target="premium" isOpen={aiUpgrade} onClose={() => setAiUpgrade(false)} />
      </>
    );
  }

  // ── Mobile step 2 (option picker) ──
  if (mobileStep === 2) {
    return (
      <div className="container page-body" style={{ maxWidth: '600px' }}>
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
            <button type="button" onClick={() => setMobileStep(1)}
              style={{ width: 48, height: 48, borderRadius: '50%', background: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-card)' }}
              aria-label={tc('back')}>
              <ArrowLeft size={22} color="#0f172a" strokeWidth={1.75} />
            </button>
            <span style={{ fontSize: 15, fontWeight: 600, color: '#64748b' }}>2 / 3</span>
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', lineHeight: '34px', marginBottom: 24 }}>
            {t('createOptionTitle')}
          </h1>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button type="button" onClick={() => handleSelectMode('blank')}
              style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px', borderRadius: 16, background: '#fff', border: '1.5px solid #E2E8F0', cursor: 'pointer', textAlign: 'left', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
              <span style={{ width: 44, height: 44, borderRadius: 12, background: '#F0FDF4', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Plus size={22} color="#16a34a" />
              </span>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block', fontWeight: 700, fontSize: 15, color: '#0f172a' }}>{t('createOptionBlank')}</span>
                <span style={{ display: 'block', fontSize: 13, color: '#64748b', marginTop: 2 }}>{t('createOptionBlankDesc')}</span>
              </span>
            </button>

            <button type="button" onClick={() => handleSelectMode('duplicate')}
              style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px', borderRadius: 16, background: '#fff', border: '1.5px solid #E2E8F0', cursor: 'pointer', textAlign: 'left', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
              <span style={{ width: 44, height: 44, borderRadius: 12, background: '#EDE7FB', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Copy size={20} color="#6D3FD1" />
              </span>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block', fontWeight: 700, fontSize: 15, color: '#0f172a' }}>{t('createOptionDuplicate')}</span>
                <span style={{ display: 'block', fontSize: 13, color: '#64748b', marginTop: 2 }}>{t('createOptionDuplicateDesc')}</span>
              </span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px', borderRadius: 16, background: 'var(--bg-subtle)', border: '1.5px solid #E2E8F0', opacity: 0.55 }}>
              <span style={{ width: 44, height: 44, borderRadius: 12, background: '#FFF7ED', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Wand2 size={20} color="#EA580C" />
              </span>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block', fontWeight: 700, fontSize: 15, color: '#0f172a' }}>{t('createOptionAI')}</span>
                <span style={{ display: 'block', fontSize: 13, color: '#64748b', marginTop: 2 }}>{t('createOptionAIDesc')}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Mobile/desktop step 3: form or duplicate picker ──
  // (mobile with no collectives also arrives here via step 1→2→3 but step 2 handles mobile above)

  // If no collectives on desktop, we never reach here (handled in !isMobile block above)
  const clientRow = (
    <div className="form-group">
      <label className="form-label">{t('clientLabel')}</label>
      {canSetClient ? (
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <ClientSelect value={clientId} onChange={e => setClientId(e.target.value)} clients={clients} style={{ flex: 1 }} />
        <button type="button" onClick={() => setShowNewClientModal(true)} className="btn btn-secondary btn-sm" style={{ whiteSpace: 'nowrap' }} aria-label={t('newClientButton')}>
          <Plus size={14} /> {t('newClientButton')}
        </button>
      </div>
      ) : <ClientOwnerOnly />}
      {selectedClient && (
        <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 600 }}>
          <User size={12} style={{ verticalAlign: 'middle', marginRight: '0.3rem' }} aria-hidden="true" />
          {selectedClient.name}
        </div>
      )}
    </div>
  );

  return (
    <div className="container page-body" style={{ maxWidth: '600px' }}>

      {/* Mobile step-3 top bar */}
      <div className="show-mobile" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
          <button type="button" onClick={() => { setMobileStep(2); setMode(null); setSourceSurveyId(null); }}
            style={{ width: 48, height: 48, borderRadius: '50%', background: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-card)' }}
            aria-label={tc('back')}>
            <ArrowLeft size={22} color="#0f172a" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <span style={{ fontSize: 15, fontWeight: 600, color: '#64748b' }}>3 / 3</span>
        </div>

        <h1 style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', lineHeight: '34px', marginBottom: 12 }}>
          {mode === 'duplicate' ? t('duplicatePickTitle') : t('new')}
        </h1>

        {collectives.length > 0 && (
          <>
            <button type="button" onClick={() => setMobileStep(1)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 44, padding: '0 14px', borderRadius: 999, background: collectiveId ? '#f0fdf4' : '#eff6ff', border: 'none', cursor: 'pointer', marginBottom: collectiveId ? 12 : 20 }}>
              {collectiveId
                ? <Users size={15} color="#16a34a" strokeWidth={1.75} aria-hidden="true" />
                : <User size={15} color="#2563eb" strokeWidth={1.75} aria-hidden="true" />}
              <span style={{ fontSize: 15, fontWeight: 700, color: collectiveId ? '#166534' : '#1d4ed8' }}>
                {collectiveId ? (selectedCollective?.name || t('collectiveFallback')) : t('personalLabel')}
              </span>
              <ChevronDown size={14} color={collectiveId ? '#166534' : '#1d4ed8'} aria-hidden="true" />
            </button>
            {collectiveId && selectedCollective && (
              <div style={{ marginBottom: 20 }}>
                <SharingBanner collectiveName={selectedCollective.name} />
              </div>
            )}
          </>
        )}
      </div>

      {/* Desktop header — only shown when user has no collectives (falls through here) */}
      <div className="hide-mobile">
        <div style={{ padding: '0.85rem 0 0.25rem' }}>
          <AppLink href={`${navPrefix}/felmeres`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.825rem', fontWeight: 600 }}>
            <ArrowLeft size={15} /> {t('back')}
          </AppLink>
        </div>
        <div style={{ marginBottom: '1.5rem', paddingTop: '0.5rem' }}>
          <h1 className="page-title">{t('new')}</h1>
        </div>
      </div>

      <ErrorBanner message={error} style={{ marginBottom: '1rem' }} />

      {/* Duplicate picker (mobile step 3 with duplicate mode) — workspace pods */}
      {mode === 'duplicate' && (
        <>
          <div style={{ position: 'relative', marginBottom: 12 }}>
            <Search size={15} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#64748b', pointerEvents: 'none' }} />
            <input maxLength={LIMIT.search} type="text" className="form-control" style={{ paddingLeft: 42 }} placeholder={t('duplicateSearch')} value={dupSearch} onChange={e => setDupSearch(e.target.value)} disabled={dupLoading} />
          </div>

          {dupLoading ? (
            <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-muted)', fontSize: 14 }}>{t('saving')}</div>
          ) : dupGroups.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-muted)', fontSize: 14 }}>{t('duplicateEmpty')}</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 24 }}>
              {dupGroups.map(group => {
                const dNorm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
                const matched = dupSearch
                  ? group.surveys.filter(s => dNorm(s.title).includes(dNorm(dupSearch)) || dNorm(s.location || '').includes(dNorm(dupSearch)))
                  : group.surveys;
                if (matched.length === 0) return null;
                const isExpanded = dupSearch ? true : dupExpanded[group.id] !== false;
                return (
                  <div key={group.id} style={{ borderRadius: 16, overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                    <button type="button"
                      onClick={() => !dupSearch && setDupExpanded(prev => Object.fromEntries(Object.keys(prev).map(k => [k, k === group.id ? !prev[k] : false])))}
                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: group.colors.deep || '#15181E', border: 0, cursor: dupSearch ? 'default' : 'pointer', textAlign: 'left' }}>
                      <span style={{ width: 10, height: 10, borderRadius: 5, background: group.colors.bg || '#2A2F3A', flexShrink: 0 }} />
                      <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '0.03em' }}>{group.name}</span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.45)', marginRight: 4 }}>{matched.length}</span>
                      {!dupSearch && (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" strokeLinecap="round"
                          style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} aria-hidden="true">
                          <path d="M6 9l6 6 6-6"/>
                        </svg>
                      )}
                    </button>
                    {isExpanded && matched.map(s => {
                      const isSelected = s.id === sourceSurveyId;
                      return (
                        <button key={s.id} type="button" onClick={() => setSourceSurveyId(s.id)}
                          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: isSelected ? '#EDE7FB' : 'var(--bg-card)', border: 0, borderTop: '1px solid var(--border-subtle)', cursor: 'pointer', textAlign: 'left' }}>
                          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
                            <span style={{ fontWeight: 700, fontSize: 14, color: isSelected ? '#6D3FD1' : 'var(--text-primary)' }}>{s.title}</span>
                            {(s.location || s.date) && (
                              <span style={{ fontSize: 12, color: isSelected ? '#6D3FD1' : 'var(--text-muted)', opacity: 0.85 }}>
                                {[s.location, s.date ? formatDate(s.date) : null].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </span>
                          {isSelected && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6D3FD1" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          <div className="show-mobile" style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {!canCreateHere && <UpgradePrompt target={upgradeTarget || 'premium'} variant="inline" />}
            <button type="button" onClick={handleDuplicate} disabled={isSubmitting || !sourceSurveyId || !canCreateHere}
              style={{ width: '100%', height: 56, borderRadius: 999, background: '#6D3FD1', border: 'none', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: (!sourceSurveyId || isSubmitting || !canCreateHere) ? 0.5 : 1 }}>
              {isSubmitting ? t('saving') : t('duplicateBtn')}
            </button>
          </div>
        </>
      )}

      {/* Blank form */}
      {mode !== 'duplicate' && (
        <form onSubmit={handleSubmit}>
          <div className="hide-mobile">
            <CollectiveSelector value={collectiveId} onChange={setCollectiveId} />
            {collectiveId && (
              <div style={{ marginBottom: 16 }}>
                <SharingBanner collectiveName={selectedCollective?.name} />
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="sv-title">{t('titleLabel')}</label>
            <input maxLength={LIMIT.name} id="sv-title" type="text" className="form-control" required autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder={t('titlePlaceholder')} />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="sv-location">{t('locationLabel')}</label>
            <div style={{ position: 'relative' }}>
              <MapPin size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#64748b', pointerEvents: 'none' }} aria-hidden="true" />
              <input maxLength={LIMIT.address} id="sv-location" type="text" className="form-control" style={{ paddingLeft: 40 }} value={location} onChange={e => setLocation(e.target.value)} placeholder={t('locationPlaceholder')} />
            </div>
          </div>

          <div className="hide-mobile">{clientRow}</div>

          <div className="form-group hide-mobile">
            <label className="form-label" style={{ display: 'block', marginBottom: 10 }}>{t('roomsLabel')}</label>
            <RoomChips selected={rooms} onChange={setRooms} />
          </div>

          <div className="hide-mobile">
            <div className="form-group">
              <label className="form-label" htmlFor="sv-date">{t('dateLabel')}</label>
              <input id="sv-date" type="date" className="form-control" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="sv-notes">{t('notesLabel')}</label>
              <textarea maxLength={LIMIT.long} id="sv-notes" rows={3} className="form-control" value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('notesPlaceholder')} />
            </div>
          </div>

          <div className="show-mobile" style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {!canCreateHere && <UpgradePrompt target={upgradeTarget || 'premium'} variant="inline" />}
            <button type="submit" disabled={isSubmitting || !canCreateHere} style={{ width: '100%', height: 56, borderRadius: 999, background: '#0f172a', border: 'none', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', opacity: (!canCreateHere || isSubmitting) ? 0.5 : 1 }}>
              {isSubmitting ? t('saving') : t('startSurvey')}
            </button>
          </div>
        </form>
      )}

      <NewClientModal isOpen={showNewClientModal} onClose={() => setShowNewClientModal(false)} onCreate={handleClientCreated} />
      <UpgradeModal isOpen={!!upgradeModal} onClose={() => setUpgradeModal(null)} docType={upgradeModal?.docType} />
    </div>
  );
}
