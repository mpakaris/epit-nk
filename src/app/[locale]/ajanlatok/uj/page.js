'use client';

import React, { useState, useEffect, Suspense } from 'react';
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
import CollectiveSelector from '@/components/CollectiveSelector';
import ClientSelect from '@/components/ClientSelect';
import PageSpinner from '@/components/PageSpinner';
import WorkspacePicker from '@/components/mobile/WorkspacePicker';
import SharingBanner from '@/components/mobile/SharingBanner';
import useMobile from '@/hooks/useMobile';
import OfferNewMobile from '../mobile/OfferNewMobile';
import { podColor } from '@/lib/podColor';
import { formatDate } from '@/lib/constants';
import {
  ArrowLeft, Check, Loader2, Plus, Ruler, User, Search, X,
  ChevronDown, Users, Info,
} from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';
import { CopyOfferFields, AiOfferFields } from './OfferStartFields';
import { apiFetch } from '@/lib/apiFetch';

const today  = () => new Date().toISOString().split('T')[0];
const nextDay = (d) => { const dt = new Date(d); dt.setDate(dt.getDate() + 1); return dt.toISOString().split('T')[0]; };

function NewClientModal({ isOpen, onClose, onCreate }) {
  const t = useTranslations('quotes');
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
  const handleSave = async () => {
    if (!name.trim()) { setError(t('newClientNameRequired')); return; }
    setSaving(true);
    try { await onCreate({ name: name.trim(), phone: phone.trim(), email: email.trim(), address: address.trim(), gdprConsent: gdpr }); reset(); }
    catch (err) { setError(err.message || tc('error')); }
    finally { setSaving(false); }
  };
  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={t('newClientTitle')}>
      <ErrorBanner message={error} style={{ marginBottom: '0.85rem' }} />
      <div className="form-group"><label className="form-label">{t('newClientNameLabel')}</label><input maxLength={LIMIT.name} type="text" className="form-control" autoFocus value={name} onChange={e => setName(e.target.value)} placeholder={t('newClientNamePlaceholder')} /></div>
      <div className="grid-2col">
        <div className="form-group" style={{ margin: 0 }}><label className="form-label">{t('newClientPhoneLabel')}</label><input maxLength={LIMIT.phone} type="tel" className="form-control" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+36 70 …" /></div>
        <div className="form-group" style={{ margin: 0 }}><label className="form-label">{t('newClientEmailLabel')}</label><input maxLength={LIMIT.email} type="email" className="form-control" required value={email} onChange={e => setEmail(e.target.value)} placeholder="email@…" /></div>
      </div>
      <div className="form-group" style={{ marginTop: '0.75rem' }}><label className="form-label">{t('newClientAddressLabel')}</label><input maxLength={LIMIT.address} type="text" className="form-control" value={address} onChange={e => setAddress(e.target.value)} placeholder={t('newClientAddressPlaceholder')} /></div>
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', padding: '0.65rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', border: `1px solid ${gdpr ? 'var(--success-border)' : 'var(--border-subtle)'}`, cursor: 'pointer', margin: '0.75rem 0' }}>
        <input type="checkbox" checked={gdpr} onChange={e => setGdpr(e.target.checked)} style={{ marginTop: '0.15rem', flexShrink: 0, accentColor: 'var(--accent)', width: 14, height: 14 }} />
        <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>{t('newClientGdprText')} <span style={{ color: 'var(--danger-text)', fontWeight: 700 }}>*</span></span>
      </label>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={handleClose}>{tc('cancel')}</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={saving || !gdpr} onClick={handleSave}>{saving ? <><Loader2 size={13} className="animate-spin" />{tc('creating')}</> : tc('create')}</button>
      </div>
    </Modal>
  );
}

function NewQuotePageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isMobile = useMobile();
  const t = useTranslations('quotes');
  const tc = useTranslations('common');
  const {
    clients, surveys, loading, dataReady,
    createQuote, createClient,
    currentUser, effectiveCollectives,
    activeCollectiveId, setActiveContext,
    isDemoMode,
    quotes, createQuoteSection, createQuoteEntry, cacheQuote,
  } = useApp();

  const navPrefix = isDemoMode ? '/demo' : '';
  const AppLink = isDemoMode ? Link : LocaleLink;
  const collectives = (effectiveCollectives || []).map(c => ({ id: c.collective_id, name: c.name, role: c.role }));

  // Opened from a project card's "+": workspace, name, client and survey are already decided
  const fromCard = searchParams.get('from') === 'card';
  const ws = searchParams.get('ws');
  const jobId = searchParams.get('job') || undefined;
  const preCheckId = searchParams.get('precheck') || undefined;

  const [mobileStep, setMobileStep] = useState(fromCard ? 2 : 1);
  const [collectiveId, setCollectiveId] = useState(ws && ws !== 'personal' ? ws : null);

  const [surveyId, setSurveyId]   = useState(searchParams.get('from_survey') || searchParams.get('survey') || null);
  const [surveySearch, setSurveySearch] = useState('');
  const [showSurveyDropdown, setShowSurveyDropdown] = useState(false);
  const [templateSurveys, setTemplateSurveys] = useState([]);
  const [templateSurveysLoading, setTemplateSurveysLoading] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(false);

  const [title, setTitle]             = useState(searchParams.get('title')       || '');
  const [location, setLocation]       = useState(searchParams.get('location')    || '');
  const [workType, setWorkType]       = useState('');
  const [description, setDescription] = useState(searchParams.get('description') || '');
  const [startDate, setStartDate]     = useState('');
  const [endDate, setEndDate]         = useState('');
  const [clientId, setClientId]       = useState(searchParams.get('client_id') || searchParams.get('client') || '');
  const [taxPercent, setTaxPercent]   = useState(String(currentUser?.default_tax_percent ?? 27));

  const [error, setError]                   = useState('');
  const [isSubmitting, setIsSubmitting]     = useState(false);
  const [showNewClientModal, setShowNewClientModal] = useState(false);
  const [upgradeModal, setUpgradeModal]     = useState(null);

  // How the offer is filled: 'form' (blank or from a survey), 'copy' or 'ai'
  const [mode, setMode] = useState('form');
  const [source, setSource] = useState({ id: '', data: null });
  const [sourceSections, setSourceSections] = useState(new Set());
  const [aiText, setAiText] = useState('');
  const [aiLabourOnly, setAiLabourOnly] = useState(false);
  const [aiUpgrade, setAiUpgrade] = useState(false);
  const { allowed: canUseAI } = useFeatureGate('ai_prompts', { inCollective: !!collectiveId });

  const pickSource = async (quoteId) => {
    setSource({ id: quoteId, data: null });
    setSourceSections(new Set());
    if (!quoteId) return;
    const res = await apiFetch(`/api/quotes/${quoteId}`, { quiet: true });
    if (!res.ok) { setError(t('saveError')); return; }
    const data = await res.json();
    setSource(current => (current.id === quoteId ? { id: quoteId, data } : current));
    setSourceSections(new Set((data.sections || []).map(s => s.id)));
  };
  const toggleSourceSection = (sectionId) => setSourceSections(prev => {
    const next = new Set(prev);
    if (next.has(sectionId)) next.delete(sectionId); else next.add(sectionId);
    return next;
  });

  const copySections = async (quoteId) => {
    const sections = (source.data.sections || []).filter(s => sourceSections.has(s.id));
    const entries = source.data.entries || [];
    const copyEntry = (e, sectionId) => createQuoteEntry({
      quoteId, userId: currentUser.id, workDescription: e.work_description, amountHuf: e.amount_huf,
      notes: e.notes || '', entryType: e.entry_type, quantity: e.quantity, unit: e.unit,
      unitPrice: e.unit_price, sectionId, product: e,
    });
    for (const section of sections) {
      const created = await createQuoteSection(quoteId, {
        name: section.name, description: section.description || null,
        width_m: section.width_m ?? null, length_m: section.length_m ?? null, height_m: section.height_m ?? null,
        window_count: section.window_count || 0, door_count: section.door_count || 0,
        sort_order: section.sort_order ?? 0,
      });
      for (const e of entries.filter(e => e.section_id === section.id)) await copyEntry(e, created.id);
    }
    for (const e of entries.filter(e => !e.section_id)) await copyEntry(e, null);
  };

  const createWithAI = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      const res = await apiFetch('/api/quotes/ai-generate', { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: aiText.trim(), title: title.trim(), client_id: clientId || null,
          collective_id: collectiveId, tax_percent: Number(taxPercent) || 0,
          labourOnly: aiLabourOnly, job_id: jobId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'LIMIT_REACHED') setUpgradeModal({ docType: data.docType });
        else setError(data.error || t('saveError'));
        setIsSubmitting(false);
        return;
      }
      // So the detail page finds it at once
      const created = await apiFetch(`/api/quotes/${data.quoteId}`, { quiet: true });
      if (created.ok) {
        const { quote } = await created.json();
        if (quote) cacheQuote(quote);
      }
      if (collectiveId !== activeCollectiveId) setActiveContext(collectiveId);
      router.push(`${navPrefix}/ajanlatok/${data.quoteId}`);
    } catch {
      setError(t('saveError'));
      setIsSubmitting(false);
    }
  };

  // Inline new-client form state (desktop only — avoids stacked modals)
  const [ncName,  setNcName]  = useState('');
  const [ncEmail, setNcEmail] = useState('');
  const [ncGdpr,  setNcGdpr]  = useState(false);
  const [ncError, setNcError] = useState('');
  const [ncSaving,setNcSaving]= useState(false);

  const resetNc = () => { setNcName(''); setNcEmail(''); setNcGdpr(false); setNcError(''); };
  const closeNc = () => { resetNc(); setShowNewClientModal(false); };
  const submitNc = async () => {
    if (!ncName.trim()) { setNcError(t('newClientNameRequired')); return; }
    setNcSaving(true);
    try {
      const c = await createClient({ name: ncName.trim(), email: ncEmail.trim(), gdprConsent: ncGdpr });
      setClientId(c.id);
      closeNc();
    } catch (err) { setNcError(err.message || tc('error')); }
    finally { setNcSaving(false); }
  };

  const selectedSurvey    = templateSurveys.find(s => s.id === surveyId);
  const selectedCollective = collectives.find(c => c.id === collectiveId);
  const canSetClient = useClientRights(collectiveId, setClientId);
  const isContributorCollective = !!(collectiveId && selectedCollective?.role !== 'owner');

  useEffect(() => {
    const last = localStorage.getItem('last_tax_percent');
    if (last) setTaxPercent(last);
  }, []);

  useEffect(() => {
    if (isDemoMode) {
      setTemplateSurveys(surveys.map(s => ({ ...s, _source: 'personal' })));
      return;
    }
    setTemplateSurveysLoading(true);
    const params = new URLSearchParams();
    if (collectiveId)    params.set('collective_id',    collectiveId);
    if (includeInactive) params.set('include_inactive', 'true');
    apiFetch(`/api/surveys/for-offer-template?${params}`)
      .then(r => r.ok ? r.json() : { surveys: [] })
      .then(d => setTemplateSurveys(d.surveys || []))
      .finally(() => setTemplateSurveysLoading(false));
  }, [collectiveId, includeInactive, isDemoMode]);

  const handleTaxChange = (v) => {
    setTaxPercent(v);
    localStorage.setItem('last_tax_percent', v);
  };

  useEffect(() => {
    if (!selectedSurvey) return;
    if (!title       && selectedSurvey.title)     setTitle(selectedSurvey.title);
    if (!location    && selectedSurvey.location)  setLocation(selectedSurvey.location);
    if (!clientId    && selectedSurvey.client_id) setClientId(selectedSurvey.client_id);
    if (!description && selectedSurvey.notes)     setDescription(selectedSurvey.notes);
  }, [surveyId]);

  const clearSurvey = () => {
    setSurveyId(null); setSurveySearch('');
    setTitle(''); setLocation(''); setClientId(''); setDescription('');
  };

  const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const filteredSurveys = surveySearch
    ? templateSurveys.filter(s => norm(s.title).includes(norm(surveySearch)) || norm(s.location).includes(norm(surveySearch)))
    : templateSurveys;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) { setError(t('titleRequired')); return; }
    if (mode === 'ai') {
      if (!aiText.trim()) { setError(t('aiDescribeEmptyError')); return; }
      await createWithAI();
      return;
    }
    if (mode === 'copy' && !source.data) return;
    setError('');
    setIsSubmitting(true);
    try {
      const quote = await createQuote({
        title: title.trim(), location: location.trim(), workType: workType.trim(),
        description: description.trim(), startDate: startDate || null, endDate: endDate || null,
        clientId: clientId || null, taxPercent: Number(taxPercent) || 0,
        surveyId: (mode === 'form' && surveyId) || null, collectiveId: isContributorCollective ? null : collectiveId,
        jobId, preCheckId,
      });
      if (isContributorCollective) {
        await apiFetch('/api/transfer-requests', { quiet: true,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ document_type: 'quote', document_id: quote.id, collective_id: collectiveId }),
        });
      }
      if (mode === 'copy') await copySections(quote.id);
      if (mode === 'form' && surveyId) {
        await apiFetch(`/api/quotes/${quote.id}/import-survey`, { quiet: true,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }).catch(() => {});
      }
      // Switch to the workspace the offer was created in before navigating,
      // so the offer detail page opens in the right context.
      const targetCollective = isContributorCollective ? null : collectiveId;
      if (targetCollective !== activeCollectiveId) {
        setActiveContext(targetCollective);
      }
      router.push(`${navPrefix}/ajanlatok/${quote.id}`);
    } catch (err) {
      if (err.code === 'LIMIT_REACHED') { setUpgradeModal({ docType: err.docType }); setIsSubmitting(false); return; }
      setError(err.message || t('saveError'));
      setIsSubmitting(false);
    }
  };

  if (isMobile) return <OfferNewMobile />;

  if (loading || !dataReady) return <PageSpinner />;

  // ── Step 1: workspace picker (full-screen on mobile, centered modal on desktop) ──
  if (collectives.length > 0 && mobileStep === 1) {
    return (
      <WorkspacePicker
        collectives={collectives}
        selected={collectiveId}
        onChange={setCollectiveId}
        onClose={() => router.back()}
        onNext={() => setMobileStep(2)}
        docType="quote"
      />
    );
  }

  const surveyContextNote = collectiveId
    ? t('surveyContextCollective', { name: selectedCollective?.name || t('collectiveFallback') })
    : t('surveyContextPersonal');

  const personalSurveys   = filteredSurveys.filter(s => s._source === 'personal');
  const collectiveSurveys = filteredSurveys.filter(s => s._source === 'collective');

  const SurveyPickerRow = ({ s }) => (
    <button key={s.id} type="button"
      onMouseDown={() => { setSurveyId(s.id); setSurveySearch(''); setShowSurveyDropdown(false); }}
      style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.1rem', padding: '0.65rem 1rem', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', borderBottom: '1px solid var(--border-subtle)', opacity: s.archived_at ? 0.6 : 1 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
        <span style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text-primary)' }}>{s.title}</span>
        {s.archived_at && <span style={{ fontSize: '0.62rem', fontWeight: 700, padding: '0.1rem 0.35rem', borderRadius: 999, background: 'var(--bg-subtle)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)', whiteSpace: 'nowrap' }}>{t('surveyInactive')}</span>}
      </div>
      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        {[s.location, s.date ? formatDate(s.date) : null].filter(Boolean).join(' · ')}
      </span>
    </button>
  );

  const SurveyPicker = () => (
    <div className="card mb-4" style={{ padding: '1.25rem' }}>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>
        {t('surveyOptional', { note: t('surveyNote') })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.85rem' }}>
        <Info size={12} color="var(--text-muted)" style={{ flexShrink: 0 }} />
        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{surveyContextNote}</span>
      </div>
      {selectedSurvey ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', background: 'var(--accent-light)', border: '1px solid var(--accent-border)' }}>
          <Ruler size={16} color="var(--accent)" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, color: 'var(--accent)' }}>{selectedSurvey.title}</div>
            {selectedSurvey.location && <div style={{ fontSize: '0.78rem', color: 'var(--accent)', opacity: 0.8 }}>{selectedSurvey.location}</div>}
            {selectedSurvey._source === 'collective' && (
              <div style={{ fontSize: '0.7rem', color: 'var(--accent)', opacity: 0.7, marginTop: '0.1rem' }}>{t('collectionSurvey')}</div>
            )}
          </div>
          <button type="button" onClick={clearSurvey} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent)', padding: '0.2rem', display: 'flex' }}>
            <X size={16} />
          </button>
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
          <input maxLength={LIMIT.search}
            type="text" className="form-control" style={{ paddingLeft: '2.25rem' }}
            placeholder={templateSurveysLoading ? t('surveysLoading') : templateSurveys.length === 0 ? t('surveysEmpty') : t('surveysSearchPlaceholder')}
            disabled={templateSurveysLoading || templateSurveys.length === 0}
            value={surveySearch}
            onChange={e => { setSurveySearch(e.target.value); setShowSurveyDropdown(true); }}
            onFocus={() => setShowSurveyDropdown(true)}
            onBlur={() => setTimeout(() => setShowSurveyDropdown(false), 150)}
          />
          {showSurveyDropdown && templateSurveys.length > 0 && (
            <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50, background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', boxShadow: '0 4px 16px rgba(0,0,0,0.1)', maxHeight: '260px', overflowY: 'auto', marginTop: '0.25rem' }}>
              {filteredSurveys.length === 0 && !templateSurveysLoading ? (
                <div style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                  {includeInactive ? t('surveysNoResult') : t('surveysNoActive')}
                </div>
              ) : (
                <>
                  {collectiveId && collectiveSurveys.length > 0 && (
                    <>
                      <div style={{ padding: '0.45rem 1rem', fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-subtle)' }}>
                        {selectedCollective?.name || t('collectiveFallback')}
                      </div>
                      {collectiveSurveys.map(s => <SurveyPickerRow key={s.id} s={s} />)}
                    </>
                  )}
                  {personalSurveys.length > 0 && (
                    <>
                      {collectiveId && collectiveSurveys.length > 0 && (
                        <div style={{ padding: '0.45rem 1rem', fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-subtle)', borderTop: '1px solid var(--border-subtle)' }}>
                          {t('surveysPersonalGroup')}
                        </div>
                      )}
                      {personalSurveys.map(s => <SurveyPickerRow key={s.id} s={s} />)}
                    </>
                  )}
                </>
              )}
              <button
                type="button"
                onMouseDown={e => { e.preventDefault(); setIncludeInactive(v => !v); }}
                style={{ width: '100%', padding: '0.6rem 1rem', background: 'var(--bg-subtle)', border: 'none', borderTop: '1px solid var(--border-subtle)', cursor: 'pointer', textAlign: 'left', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              >
                {includeInactive ? t('surveysHideInactive') : t('surveysShowInactive')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const basicDataCard = (
    <div className="card mb-4" style={{ padding: '1.25rem' }}>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.05em', marginBottom: '1rem' }}>{t('basicData')}</div>
      <div className="form-group">
        <label className="form-label" htmlFor="q-title">{t('metaTitle')}</label>
        <input maxLength={LIMIT.name} id="q-title" type="text" className="form-control" required autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder={t('metaTitlePlaceholder')} />
      </div>
      <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)' }}>
        <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.05em', marginBottom: '0.85rem' }}>{t('orderer')}</div>
        {canSetClient ? (
        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '200px' }}>
            <label className="form-label" htmlFor="q-client">{t('client')}</label>
            <ClientSelect id="q-client" value={clientId} onChange={e => setClientId(e.target.value)} clients={clients} />
          </div>
          <button type="button" onClick={() => setShowNewClientModal(true)} className="btn btn-secondary btn-sm" style={{ whiteSpace: 'nowrap', marginBottom: 0 }}>
            <Plus size={14} /> {t('newClientButton')}
          </button>
        </div>
        ) : <ClientOwnerOnly />}
        {clientId && (() => { const c = clients.find(x => x.id === clientId); return c ? (
          <div style={{ marginTop: '0.65rem', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius-md)', background: 'var(--accent-light)', border: '1px solid var(--accent-border)', fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 600 }}>
            <User size={13} style={{ verticalAlign: 'middle', marginRight: '0.3rem' }} />
            {c.name}{c.phone && ` · ${c.phone}`}
          </div>
        ) : null; })()}
      </div>
    </div>
  );

  const detailsCard = (
    <div className="card mb-4" style={{ padding: '1.25rem' }}>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.05em', marginBottom: '1rem' }}>{t('details')}</div>
      <div className="grid-2col">
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" htmlFor="q-location">{t('location')}</label>
          <input maxLength={LIMIT.address} id="q-location" type="text" className="form-control" value={location} onChange={e => setLocation(e.target.value)} placeholder={t('locationPlaceholder')} />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" htmlFor="q-type">{t('workType')}</label>
          <input maxLength={LIMIT.name} id="q-type" type="text" className="form-control" value={workType} onChange={e => setWorkType(e.target.value)} placeholder={t('workTypePlaceholder')} />
        </div>
      </div>
      <div className="form-group" style={{ marginTop: '0.75rem' }}>
        <label className="form-label" htmlFor="q-desc">{t('descriptionLabel')}</label>
        <textarea maxLength={LIMIT.prompt} id="q-desc" rows={2} className="form-control" value={description} onChange={e => setDescription(e.target.value)} placeholder={t('descriptionPlaceholder')} />
      </div>
      <div className="grid-2col">
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" htmlFor="q-start">{t('plannedStart')}</label>
          <input id="q-start" type="date" className="form-control" min={today()} value={startDate} onChange={e => { const v = e.target.value; setStartDate(v); if (v && (!endDate || endDate <= v)) setEndDate(nextDay(v)); }} />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" htmlFor="q-end">{t('plannedEnd')}</label>
          <input id="q-end" type="date" className="form-control" min={startDate ? nextDay(startDate) : undefined} value={endDate} onChange={e => setEndDate(e.target.value)} />
        </div>
      </div>
      <div className="form-group" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
        <label className="form-label">{t('vatRate')}</label>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {['0', '5', '18', '27'].map(v => (
            <button key={v} type="button" onClick={() => handleTaxChange(v)}
              style={{ padding: '0.35rem 0.85rem', borderRadius: 'var(--radius-md)', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', background: taxPercent === v ? 'var(--accent)' : 'var(--bg-subtle)', color: taxPercent === v ? '#fff' : 'var(--text-secondary)', border: `1px solid ${taxPercent === v ? 'var(--accent)' : 'var(--border-subtle)'}` }}>{v}%</button>
          ))}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <input type="number" min="0" max="100" step="0.5" className="form-control text-mono" style={{ width: '80px' }} value={taxPercent} onChange={e => handleTaxChange(e.target.value)} />
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)' }}>%</span>
          </div>
        </div>
      </div>
    </div>
  );

  // ── Desktop: same shell as WorkspacePicker, different content ────────────
  if (!isMobile) {
    const handleBack = () => collectives.length > 0 ? setMobileStep(1) : router.back();

    const surveyDropdown = (
      <div style={{ position: 'relative' }}>
        <Search size={15} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
        <input maxLength={LIMIT.search}
          type="text"
          className="dk-input"
          style={{ paddingLeft: 42 }}
          placeholder={templateSurveysLoading ? t('surveysLoading') : templateSurveys.length === 0 ? t('surveysEmpty') : t('surveysSearchPlaceholder')}
          disabled={templateSurveysLoading || templateSurveys.length === 0}
          value={surveySearch}
          onChange={e => { setSurveySearch(e.target.value); setShowSurveyDropdown(true); }}
          onFocus={() => setShowSurveyDropdown(true)}
          onBlur={() => setTimeout(() => setShowSurveyDropdown(false), 150)}
        />
        {showSurveyDropdown && templateSurveys.length > 0 && (
          <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50, background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', boxShadow: '0 4px 16px rgba(0,0,0,0.1)', maxHeight: 220, overflowY: 'auto', marginTop: 4 }}>
            {filteredSurveys.length === 0 ? (
              <div style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: 13 }}>
                {includeInactive ? t('surveysNoResult') : t('surveysNoActive')}
              </div>
            ) : (
              <>
                {collectiveId && collectiveSurveys.length > 0 && (<>
                  <div style={{ padding: '6px 14px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--text-muted)', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-subtle)' }}>
                    {selectedCollective?.name || t('collectiveFallback')}
                  </div>
                  {collectiveSurveys.map(s => <SurveyPickerRow key={s.id} s={s} />)}
                </>)}
                {personalSurveys.length > 0 && (<>
                  {collectiveId && collectiveSurveys.length > 0 && (
                    <div style={{ padding: '6px 14px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--text-muted)', background: 'var(--bg-subtle)', borderTop: '1px solid var(--border-subtle)', borderBottom: '1px solid var(--border-subtle)' }}>
                      {t('surveysPersonalGroup')}
                    </div>
                  )}
                  {personalSurveys.map(s => <SurveyPickerRow key={s.id} s={s} />)}
                </>)}
              </>
            )}
            <button type="button" onMouseDown={e => { e.preventDefault(); setIncludeInactive(v => !v); }}
              style={{ width: '100%', padding: '8px 14px', background: 'var(--bg-subtle)', border: 'none', borderTop: '1px solid var(--border-subtle)', cursor: 'pointer', textAlign: 'left', fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
              {includeInactive ? t('surveysHideInactive') : t('surveysShowInactive')}
            </button>
          </div>
        )}
      </div>
    );

    return (
      <>
        {/* Same shell as WorkspacePicker desktop */}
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
              <button type="button" onClick={showNewClientModal ? closeNc : handleBack}
                style={{ width: 48, height: 48, borderRadius: '50%', background: 'var(--bg-subtle)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ArrowLeft size={22} color="#0f172a" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <span style={{ fontSize: 15, fontWeight: 600, color: '#64748b' }}>{collectives.length > 0 ? '2 / 2' : ''}</span>
            </div>

            {showNewClientModal ? (
              <>
                {/* New client form — inline, no second modal */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px 24px' }}>
                  <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.025em', lineHeight: '30px', marginBottom: 6 }}>
                    {t('newClientTitle')}
                  </h1>
                  <p style={{ fontSize: 15, fontWeight: 500, color: '#475569', marginBottom: 24, lineHeight: '22px' }}>&nbsp;</p>

                  {ncError && (
                    <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', padding: '0.6rem 0.85rem', borderRadius: 'var(--radius-md)', fontSize: '0.825rem', marginBottom: '1rem' }}>
                      {ncError}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>{t('newClientNameLabel')}</label>
                      <input maxLength={LIMIT.name} type="text" className="dk-input" autoFocus value={ncName} onChange={e => setNcName(e.target.value)} placeholder={t('newClientNamePlaceholder')} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>{t('newClientEmailLabel')}</label>
                      <input maxLength={LIMIT.email} type="email" className="dk-input" value={ncEmail} onChange={e => setNcEmail(e.target.value)} placeholder="email@…" />
                    </div>
                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 14px', borderRadius: 14, background: ncGdpr ? 'var(--success-bg)' : 'var(--bg-subtle)', border: `1px solid ${ncGdpr ? 'var(--success-border)' : 'var(--border-subtle)'}`, cursor: 'pointer' }}>
                      <input type="checkbox" checked={ncGdpr} onChange={e => setNcGdpr(e.target.checked)} style={{ marginTop: 2, flexShrink: 0, accentColor: 'var(--accent)', width: 16, height: 16 }} />
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{t('newClientGdprText')} <span style={{ color: 'var(--danger-text)', fontWeight: 700 }}>*</span></span>
                    </label>
                  </div>
                </div>
                <div style={{ padding: '0 16px 24px', flexShrink: 0 }}>
                  <button type="button" onClick={submitNc} disabled={ncSaving || !ncGdpr || !ncName.trim()}
                    style={{ width: '100%', height: 56, borderRadius: 999, background: '#0f172a', border: 'none', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', opacity: (!ncGdpr || !ncName.trim() || ncSaving) ? 0.5 : 1 }}>
                    {ncSaving ? tc('creating') : tc('create')}
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Offer form */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px 24px' }}>
                  <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.025em', lineHeight: '30px', marginBottom: 6 }}>
                    {t('new')}
                  </h1>
                  <p style={{ fontSize: 15, fontWeight: 500, color: '#475569', marginBottom: 24, lineHeight: '22px' }}>
                    {selectedCollective ? selectedCollective.name : t('desktop.workspacePersonal')}
                  </p>

                  {error && (
                    <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', padding: '0.6rem 0.85rem', borderRadius: 'var(--radius-md)', fontSize: '0.825rem', marginBottom: '1rem' }}>
                      {error}
                    </div>
                  )}

                  <form id="new-quote-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {!isDemoMode && (
                      <div role="group" aria-label={t('originTitle')} style={{ display: 'flex', gap: 8 }}>
                        {[['form', 'originBlankTitle'], ['copy', 'originDuplicateTitle'], ['ai', 'originAiTitle']]
                          // The AI route creates directly in the collective, which only its owner may do
                          .filter(([key]) => key !== 'ai' || !isContributorCollective)
                          .map(([key, label]) => (
                            <button key={key} type="button" className={`dk-btn ${mode === key ? 'dk-btn-dark' : 'dk-btn-l'}`} aria-pressed={mode === key}
                              style={{ flex: 1, justifyContent: 'center' }}
                              onClick={() => (key === 'ai' && !canUseAI ? setAiUpgrade(true) : setMode(key))}>
                              {t(label)}
                            </button>
                          ))}
                      </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>{t('metaTitle')}</label>
                      <input maxLength={LIMIT.name} type="text" className="dk-input" autoFocus required value={title} onChange={e => setTitle(e.target.value)} placeholder={t('metaTitlePlaceholder')} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>{t('client')}</label>
                      {canSetClient ? (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <ClientSelect value={clientId} onChange={e => setClientId(e.target.value)} clients={clients} style={{ flex: 1 }} className="dk-input" />
                        <button type="button" onClick={() => setShowNewClientModal(true)}
                          style={{ width: 46, height: 46, borderRadius: 23, border: 0, background: '#2563EB', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}><Plus size={20} aria-hidden="true" /></button>
                      </div>
                      ) : <ClientOwnerOnly />}
                    </div>
                    {mode === 'copy' && (
                      <CopyOfferFields quotes={(quotes || []).filter(q => !q.deleted_at)} source={source} selected={sourceSections} onPickQuote={pickSource} onToggle={toggleSourceSection} />
                    )}
                    {mode === 'ai' && (
                      <AiOfferFields text={aiText} onText={setAiText} labourOnly={aiLabourOnly} onLabourOnly={setAiLabourOnly} onError={setError} busy={isSubmitting} />
                    )}
                    {mode === 'form' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 150 }}>
                        <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>{t('desktop.surveyTemplate')}</label>
                        {selectedSurvey ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 12, background: '#EDE7FB', border: '1px solid #D8CCFA' }}>
                            <Ruler size={16} color="#6D3FD1" style={{ flexShrink: 0 }} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: 14, color: '#6D3FD1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedSurvey.title}</div>
                              {selectedSurvey.location && <div style={{ fontSize: 12, color: '#6D3FD1', opacity: 0.75 }}>{selectedSurvey.location}</div>}
                            </div>
                            <button type="button" onClick={clearSurvey} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6D3FD1', display: 'flex', padding: 4 }}><X size={16} /></button>
                          </div>
                        ) : surveyDropdown}
                      </div>
                    )}
                  </form>
                </div>
                <div style={{ padding: '0 16px 24px', flexShrink: 0 }}>
                  <button type="submit" form="new-quote-form" disabled={isSubmitting || !title.trim() || (mode === 'copy' && !source.data) || (mode === 'ai' && !aiText.trim())}
                    style={{ width: '100%', height: 56, borderRadius: 999, background: '#0f172a', border: 'none', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', opacity: (!title.trim() || isSubmitting) ? 0.5 : 1 }}>
                    {isSubmitting ? tc('creating') : t('createQuote')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
        <UpgradeModal isOpen={!!upgradeModal} onClose={() => setUpgradeModal(null)} docType={upgradeModal?.docType} />
        <UpgradePrompt target="premium" isOpen={aiUpgrade} onClose={() => setAiUpgrade(false)} />
      </>
    );
  }

  // ── Mobile step 2 (or no-collectives mobile path) ─────────────────────────
  return (
    <div className="container page-body" style={{ maxWidth: '720px' }}>

      {/* Mobile step-2 top bar */}
      <div className="show-mobile" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
          <button
            type="button"
            onClick={() => collectives.length > 0 ? setMobileStep(1) : router.back()}
            style={{ width: 48, height: 48, borderRadius: '50%', background: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-card)' }}
            aria-label={tc('back')}
          >
            <ArrowLeft size={22} color="#0f172a" strokeWidth={1.75} />
          </button>
          {collectives.length > 0 && (
            <span style={{ fontSize: 15, fontWeight: 600, color: '#64748b' }}>2 / 2</span>
          )}
        </div>

        <h1 style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', lineHeight: '34px', marginBottom: 12 }}>
          {t('new')}
        </h1>

        {collectives.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setMobileStep(1)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 44, padding: '0 14px', borderRadius: 999, background: collectiveId ? '#f0fdf4' : '#eff6ff', border: 'none', cursor: 'pointer', marginBottom: collectiveId ? 12 : 20 }}
            >
              {collectiveId
                ? <Users size={15} color="#16a34a" strokeWidth={1.75} />
                : <User size={15} color="#2563eb" strokeWidth={1.75} />}
              <span style={{ fontSize: 15, fontWeight: 700, color: collectiveId ? '#166534' : '#1d4ed8' }}>
                {collectiveId ? (selectedCollective?.name || t('collectiveFallback')) : t('personalWorkspace')}
              </span>
              <ChevronDown size={14} color={collectiveId ? '#166534' : '#1d4ed8'} />
            </button>
            {collectiveId && selectedCollective && (
              <div style={{ marginBottom: 20 }}>
                <SharingBanner collectiveName={selectedCollective.name} />
              </div>
            )}
          </>
        )}
      </div>

      <ErrorBanner message={error} style={{ marginBottom: '1rem' }} />

      <form onSubmit={handleSubmit}>
        <SurveyPicker />
        {basicDataCard}

        <div className="show-mobile" style={{ marginTop: 24 }}>
          <button type="submit" disabled={isSubmitting} style={{ width: '100%', height: 56, borderRadius: 999, background: '#0f172a', border: 'none', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer' }}>
            {isSubmitting ? tc('creating') : t('createQuote')}
          </button>
        </div>
      </form>

      <NewClientModal
        isOpen={showNewClientModal}
        onClose={() => setShowNewClientModal(false)}
        onCreate={async (fields) => { const c = await createClient({ ...fields }); setClientId(c.id); setShowNewClientModal(false); }}
      />
      <UpgradeModal isOpen={!!upgradeModal} onClose={() => setUpgradeModal(null)} docType={upgradeModal?.docType} />
    </div>
  );
}

export default function NewQuotePage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <NewQuotePageInner />
    </Suspense>
  );
}
