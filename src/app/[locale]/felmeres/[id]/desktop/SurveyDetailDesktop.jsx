'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { podColor } from '@/lib/podColor';
import Modal, { ConfirmModal, AlertModal } from '@/components/Modal';
import SurveyMediaModal from '@/components/survey/SurveyMediaModal';
import SurveyDrawingsModal from '@/components/survey/SurveyDrawingsModal';
import LockedDocumentModal from '@/components/LockedDocumentModal';
import LayoutAnalysisModal from '../components/LayoutAnalysisModal';
import PageSpinner from '@/components/PageSpinner';
import { useUploadQueue } from '@/hooks/useUploadQueue';
import ReadOnlyBanner from '@/components/ReadOnlyBanner';
import { WorkspaceFrozenBanner } from '@/components/desktop/WorkspaceStatusBanners';
import { useReadOnlyUpgrade } from '@/hooks/useReadOnlyUpgrade';
import { ReadOnlyUpgradeProvider } from '@/context/ReadOnlyUpgradeContext';
import {
  Plus, Trash2, FileText, Check, Edit3, MoreHorizontal, Search, ChevronLeft, RotateCcw, Archive, ArrowRightLeft,
} from 'lucide-react';

import { useFeatureGate } from '@/hooks/useFeatureGate';
import { useDocumentTransfer } from '@/hooks/useDocumentTransfer';
import UpgradePrompt from '@/components/UpgradePrompt';
import { AiItemsModal, PropertyModal, SurveySummary } from './SurveyAiAndProperty';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { AddItemModal, ItemEditModal } from './SurveyItemModals';
import { ApplyTemplateModal } from './ApplyTemplateModal';
import { SectionDimensionsContent, EntryForm } from './SurveyEntryForm';
import { MetaDrawer } from './SurveyMetaDrawer';
import { SectionPod } from './SurveySectionPod';
import { isDocOwner } from '@/lib/docAccess';
import { formatQuantity } from '@/lib/constants';

// ── SectionNotesContent ───────────────────────────────────────────────────────
function SectionNotesContent({ entry, surveyId, canEdit }) {
  const t = useTranslations('surveyDetail');
  const { updateSurveyEntry } = useApp();
  const [localNotes, setLocalNotes] = useState(entry.description || '');
  const valuesRef = useRef({});
  valuesRef.current = { localNotes };
  const handleBlur = useCallback(async () => {
    if (!canEdit) return;
    try { await updateSurveyEntry(surveyId, entry.id, { description: valuesRef.current.localNotes.trim() || null }); }
    catch { }
  }, [canEdit, entry.id, surveyId, updateSurveyEntry]);
  return (
    <textarea maxLength={LIMIT.prompt}
      className="dk-input"
      disabled={!canEdit}
      value={localNotes}
      onChange={e => setLocalNotes(e.target.value)}
      onBlur={handleBlur}
      placeholder={t('entryNotesPlaceholder')}
      style={{ background: '#F4F5F8', boxShadow: 'none', height: 180, padding: '12px 14px', resize: 'vertical', width: '100%', boxSizing: 'border-box' }}
    />
  );
}

// ── Main desktop component ────────────────────────────────────────────────────
function SurveyDetailDesktopInner() {
  const { id }   = useParams();
  const router   = useRouter();
  const t        = useTranslations('surveyDetail');
  const ts       = useTranslations('surveys');
  const {
    loading, dataReady, surveys, clients, 
    currentUser, collectives, activeCollectiveId,
    cacheSurvey, deleteSurvey, updateSurvey,
    surveyItemsBySurvey, surveyMediaBySurvey,
    surveyEntriesBySurvey, surveyLayoutsBySurvey, surveyDrawingsBySurvey,
    fetchSurveyMedia, uploadSurveyMedia,
    createSurveyEntry, updateSurveyEntry, deleteSurveyEntry,
    createSurveyItem, updateSurveyItem, deleteSurveyItem, reviewSuggestion,
    contextSwitching,
  } = useApp();
  const { allowed: canUseTemplates } = useFeatureGate('templates_default');
  const { allowed: canUseAI } = useFeatureGate('ai_prompts');

  const p = (path) => `${path}`;

  const uploadFn = useCallback(async (rawFile, { surveyId, entryId, mediaType }) => {
    const uploaded = await uploadSurveyMedia(surveyId, [rawFile], { entryId, mediaType });
    if (mediaType === 'layout' && uploaded?.length) setPendingAnalysisLayout(uploaded[0]);
  }, [uploadSurveyMedia]);

  const { enqueue, queue: uploadQueue } = useUploadQueue({ uploadFn });

  const wsStyle = activeCollectiveId
    ? { '--dk-c': podColor(activeCollectiveId).deep }
    : {};

  // Page state
  const [openPodIds,          setOpenPodIds]          = useState(() => new Set());
  const [openPodMenuId,       setOpenPodMenuId]       = useState(null);
  const [search,              setSearch]              = useState('');
  const [addItemEntryId,      setAddItemEntryId]      = useState(null);
  const [showMenu,            setShowMenu]            = useState(false);
  const [showAddEntry,        setShowAddEntry]        = useState(false);
  const [editingEntry,        setEditingEntry]        = useState(null); // { id, name } for rename
  const [editingItem,         setEditingItem]         = useState(null);
  const [showMetaDrawer,      setShowMetaDrawer]      = useState(false);
  const [confirmModal,        setConfirmModal]        = useState(null);
  const [alertModal,          setAlertModal]          = useState(null);
  const { handleError: handleReadOnly, openUpgrade, openContactOwner } = useReadOnlyUpgrade();
  const [lockedModalOpen,     setLockedModalOpen]     = useState(false);
  const [transferAttemptCount,setTransferAttemptCount]= useState(0);
  const [pendingAnalysisLayout,setPendingAnalysisLayout]= useState(null);
  const [analyzeLayout,       setAnalyzeLayout]       = useState(null);
  const [directSurvey,        setDirectSurvey]        = useState(null);
  const [directFetching,      setDirectFetching]      = useState(false);
  const [openItemMenuId,      setOpenItemMenuId]      = useState(null);
  const [measOpen,            setMeasOpen]            = useState(false);
  const [notesOpen,           setNotesOpen]           = useState(false);
  const [mediaOpen,           setMediaOpen]           = useState(false);
  const [drawingsOpen,        setDrawingsOpen]        = useState(false);
  const [modalEntry,          setModalEntry]          = useState(null);
  const [deleteItemModal,     setDeleteItemModal]     = useState(null);
  const [deleteItemLoading,   setDeleteItemLoading]   = useState(false);
  const [showApplyTemplate,   setShowApplyTemplate]   = useState(false);
  const layoutInputRef = useRef(null);
  const [aiEntryId,           setAiEntryId]           = useState(null);
  const [propertyOpen,        setPropertyOpen]        = useState(false);
  const [upgradeAi,           setUpgradeAi]           = useState(false);
  const transfer = useDocumentTransfer({ documentType: 'survey', doc: surveys.find(s => s.id === id) || directSurvey, onUpgrade: openUpgrade });

  useEffect(() => {
    if (!openItemMenuId && !openPodMenuId) return;
    const close = () => { setOpenItemMenuId(null); setOpenPodMenuId(null); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [openItemMenuId, openPodMenuId]);

  useEffect(() => {
    if (!dataReady) return;
    fetchSurveyMedia(id).catch(() => {});
  }, [id, dataReady]);

  useEffect(() => {
    if (!dataReady) return;
    if (surveys.find(s => s.id === id)) return;
    setDirectFetching(true);
    apiFetch(`/api/surveys/${id}`).then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.survey) { setDirectSurvey(d.survey); cacheSurvey(d.survey); } })
      .catch(() => {}).finally(() => setDirectFetching(false));
  }, [id, dataReady, surveys]);

  useEffect(() => {
    const s = surveys.find(sv => sv.id === id) || directSurvey;
    if (s?.locked_reason) {
      setLockedModalOpen(true);
      apiFetch('/api/transfer-requests?outgoing=true').then(r => r.ok ? r.json() : { requests: [] })
          .then(d => { const count = (d.requests || []).filter(tr => tr.document_id === id && (tr.status === 'rejected' || tr.status === 'transfer_expired')).length; setTransferAttemptCount(count); })
          .catch(() => {});
    }
  }, [id, surveys, directSurvey]);

  if (loading || !dataReady || directFetching) return <PageSpinner />;

  const survey = surveys.find(s => s.id === id) || directSurvey;
  if (!survey) return (
    <div className="dk-page dk-mod-surveys" style={wsStyle}>
      <header className="dk-mh"><span className="dk-gl" /><div style={{ flex: 1 }}><h1 className="dk-h1">{ts('notFound')}</h1></div></header>
      <div className="dk-body"><button className="dk-btn dk-btn-l" onClick={() => router.push(p('/felmeres'))}><ChevronLeft size={18} />{ts('back')}</button></div>
    </div>
  );

  const client   = clients.find(c => c.id === survey.client_id);
  const entries  = surveyEntriesBySurvey[id] || [];
  const layouts  = surveyLayoutsBySurvey[id]  || [];
  const drawings = surveyDrawingsBySurvey[id] || [];
  const allItems = surveyItemsBySurvey?.[id]  || [];
  const mediaAll = surveyMediaBySurvey?.[id]  || [];

  const isOwner          = isDocOwner(survey, currentUser?.id);
  const myCollectiveMembership = collectives?.find(c => c.collective_id === survey.collective_id);
  const myCollectiveRole = myCollectiveMembership?.role;
  const isKollektivOwner = myCollectiveRole === 'owner';
  const isCollMember     = !!myCollectiveRole;
  const isDocLocked      = !!survey.locked_reason;
  const isReadOnly       = !!survey.is_read_only;
  const isCollectiveFrozen = !!survey.collective_id && myCollectiveMembership?.status === 'frozen';
  const guardReadOnly = (flag = isReadOnly || isCollectiveFrozen) => {
    if (!flag) return false;
    if (isCollectiveFrozen) { openContactOwner(); } else { openUpgrade(); }
    return true;
  };
  const canAdd           = !isDocLocked && !isReadOnly && !isCollectiveFrozen && (isOwner || isCollMember);
  const showAdd          = !isDocLocked && (isOwner || isCollMember); // shown when read-only too: the click offers the upgrade
  const canEditMeta      = !isDocLocked && !isReadOnly && !isCollectiveFrozen && (isKollektivOwner || isOwner);
  const canEditEntry     = (entry) => !isDocLocked && !isReadOnly && !isCollectiveFrozen && (isKollektivOwner || isOwner || entry.created_by === currentUser?.id);

  // Totals for header counters
  const confirmed  = allItems.filter(i => i.is_confirmed !== false);
  const totalItems = confirmed.length;
  const isDone     = survey.status === 'done';
  const isArchived = !!survey.archived_at;
  // Status and visibility are the owner's; a read-only document shows the upgrade prompt on click
  const canManage  = (isOwner || isCollMember) && !isDocLocked; // a contributor's try is refused with a message
  const statusKey  = isArchived ? 'statusInactive' : isDone ? 'statusDone' : survey.status === 'reopened' ? 'statusReopened' : 'statusActive';
  const totalArea  = entries.reduce((sum, e) => {
    const w = Number(e.width_m) || 0, l = Number(e.length_m) || 0;
    return sum + (w > 0 && l > 0 ? w * l : 0);
  }, 0);
  const totalAreaStr = totalArea > 0 ? totalArea.toFixed(1).replace('.', ',') : '0';

  // Modal entry derived values — read from live entries, not stale modalEntry snapshot
  const liveModalEntry     = modalEntry ? entries.find(e => e.id === modalEntry.id) : null;
  const modalEntryMedia    = liveModalEntry?.media || [];
  const modalEntryDrawings = modalEntry ? drawings.filter(d => d.entry_id === modalEntry.id) : [];

  const kicker = [ts('desktop.kicker'), client?.name].filter(Boolean).join(' · ');

  // ── Handlers ────────────────────────────────────────────────────────────────

  const handleDuplicate = async (item) => {
    if (guardReadOnly()) return;
    try {
      await createSurveyItem(id, { entry_id: item.entry_id, description: item.description, entry_type: item.entry_type || 'material', quantity: item.quantity, unit: item.unit, notes: item.notes, steps: item.steps, source: 'manual', is_confirmed: true });
    } catch (err) { if (handleReadOnly(err)) return; setAlertModal({ message: err.message }); }
  };

  const handleDeleteItem = (item) => {
    setDeleteItemModal(item);
  };

  const confirmDeleteItem = async () => {
    if (!deleteItemModal) return;
    if (guardReadOnly()) return;
    setDeleteItemLoading(true);
    try {
      await deleteSurveyItem(id, deleteItemModal.id);
      setDeleteItemModal(null);
    } catch (err) {
      if (handleReadOnly(err)) return;
      setAlertModal({ message: err.message });
    } finally {
      setDeleteItemLoading(false);
    }
  };

  const patchSurvey = async (fields) => {
    try { await updateSurvey(id, fields); }
    catch (err) { if (handleReadOnly(err)) return; setAlertModal({ message: err.message || t('statusSaveError') }); }
  };

  const askStatus = (title, message, confirmLabel, fields) => {
    setShowMenu(false);
    if (guardReadOnly()) return;
    setConfirmModal({ title, message, confirmLabel, style: { background: '#0E1116' }, onConfirm: () => patchSurvey(fields()) });
  };

  const statusActions = !canManage ? [] : [
    isDone
      ? { label: t('reopenBtn'), icon: RotateCcw, onClick: () => askStatus(t('confirmTitle'), t('confirmReopenMsg'), t('reopenBtn'), () => ({ status: 'reopened', reopened_at: new Date().toISOString() })) }
      : { label: t('closeSurveyBtn'), icon: Check, onClick: () => askStatus(t('confirmTitle'), t('confirmCloseMsg'), t('closeSurveyBtn'), () => ({ status: 'done', done_at: new Date().toISOString() })) },
    isArchived
      ? { label: t('ctxRestore'), icon: RotateCcw, onClick: () => askStatus(t('archiveRestoreTitle'), t('archiveRestoreMsg'), t('archiveRestoreConfirm'), () => ({ archived_at: null })) }
      : { label: t('ctxInactivate'), icon: Archive, onClick: () => askStatus(t('archiveInactivateTitle'), t('archiveInactivateMsg'), t('deactivateSurveyBtn'), () => ({ archived_at: new Date().toISOString() })) },
  ];

  // AI suggestions stay out of the survey until accepted
  const reviewItems = async (run) => {
    if (guardReadOnly()) return;
    const results = await run();
    const failed = results.find(r => r.status === 'rejected');
    if (failed) { if (handleReadOnly(failed.reason)) return; setAlertModal({ message: failed.reason?.message }); }
  };
  const acceptItems = (list) => reviewItems(() => Promise.allSettled(list.map(i => reviewSuggestion(id, i, true))));
  const rejectItems = (list) => reviewItems(() => Promise.allSettled(list.map(i => reviewSuggestion(id, i, false))));

  const openAi = (entryId) => {
    if (guardReadOnly()) return;
    if (!canUseAI) { setUpgradeAi(true); return; }
    setOpenPodIds(prev => new Set(prev).add(entryId));
    setAiEntryId(entryId);
  };

  const handleDeleteSurvey = () => {
    const entryCount  = entries.length;
    const mediaCount  = [...layouts, ...mediaAll].length;
    const drawingCount = drawings.length;
    const parts = [];
    if (entryCount)   parts.push(t('deleteSurveyRooms',    { count: entryCount }));
    if (mediaCount)   parts.push(t('deleteSurveyMedia',    { count: mediaCount }));
    if (drawingCount) parts.push(t('deleteSurveyDrawings', { count: drawingCount }));
    const detail = parts.length ? t('deleteSurveyPermanent', { items: parts.join(', ') }) : t('deleteSurveyNoUndo');
    setConfirmModal({
      message: t('deleteSurveyConfirm', { title: survey.title, detail }),
      onConfirm: async () => {
        try { await deleteSurvey(id); router.push(p('/felmeres')); }
        catch (err) { if (handleReadOnly(err)) return; setAlertModal({ message: err.message }); }
      },
    });
  };

  const handleDeleteEntry = (entry) => {
    const mediaCount   = entry.media?.length || 0;
    const drawingCount = drawings.filter(d => d.entry_id === entry.id).length;
    const parts = []; if (mediaCount) parts.push(t('deleteSurveyMedia', { count: mediaCount })); if (drawingCount) parts.push(t('deleteSurveyDrawings', { count: drawingCount }));
    const detail = parts.length ? t('deleteEntryWith', { items: parts.join(', ') }) : '';
    setConfirmModal({
      message: t('deleteEntryConfirm', { name: entry.name, detail }),
      onConfirm: async () => {
        if (isReadOnly) { openUpgrade(); return; }
        try {
          await deleteSurveyEntry(id, entry.id);
          setOpenPodIds(prev => { const next = new Set(prev); next.delete(entry.id); return next; });
        } catch (err) { if (handleReadOnly(err)) return; setAlertModal({ message: err.message }); }
      },
    });
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="dk-page dk-mod-surveys" style={wsStyle}>

      {/* ── Header ────────────────────────────────────────────────────────────── */}
      <header className="dk-mh">
        <span className="dk-gl" aria-hidden="true" />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="dk-kick">{ts('desktop.kicker')}</span>
          <h1 className="dk-h1">{survey.title}</h1>
          <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            {client && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 17, background: 'rgba(0,0,0,.25)', color: '#fff', fontSize: 14, fontWeight: 700 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                {client.name}
              </span>
            )}
            {survey.location && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 17, background: 'rgba(0,0,0,.25)', color: '#fff', fontSize: 14, fontWeight: 700 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                {survey.location}
              </span>
            )}
            <span style={{ display: 'inline-flex', alignItems: 'center', height: 34, padding: '0 14px', borderRadius: 17, background: '#fff', color: '#0E1116', fontSize: 14, fontWeight: 700 }}>
              {t(statusKey)}
            </span>
            {[
              { val: totalItems, label: ts('desktop.detailLabelItem') },
              { val: entries.length, label: ts('desktop.detailLabelRoom') },
              { val: totalAreaStr, label: ts('desktop.detailLabelM2') },
            ].map(c => (
              <span key={c.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 17, background: 'rgba(0,0,0,.25)', color: '#fff', fontSize: 14, fontWeight: 700 }}>
                <b>{c.val}</b>{c.label}
              </span>
            ))}
          </div>
        </div>
        <button className="dk-btn dk-btn-g" aria-label={ts('desktop.detailActionsTitle')} onClick={() => setShowMenu(true)} style={{ width: 44, padding: 0, justifyContent: 'center', flexShrink: 0 }}>
          <MoreHorizontal size={22} aria-hidden="true" />
        </button>
      </header>

      {/* ── Body ──────────────────────────────────────────────────────────────── */}
      <div className="dk-body">

        {contextSwitching ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300 }}>
            <div className="dk-ws-spinner" />
          </div>
        ) : (
          <>
            {isReadOnly && <ReadOnlyBanner />}
            {isCollectiveFrozen && !isReadOnly && <WorkspaceFrozenBanner isOwner={isKollektivOwner || isOwner} />}
            {/* ── Top bar: search + add section (right-aligned) ───────────────── */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
              <label style={{ position: 'relative', display: 'block', width: 280 }}>
                <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#5A5F68', display: 'flex', pointerEvents: 'none' }}>
                  <Search size={18} aria-hidden="true" />
                </span>
                <input maxLength={LIMIT.search} className="dk-input" placeholder={ts('desktop.detailSearchAll')} value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 42, borderRadius: 23, height: 44, width: '100%' }} />
              </label>
              {showAdd && entries.length < 30 && (
                <button className="dk-btn dk-btn-g" onClick={() => { if (!guardReadOnly()) setShowAddEntry(true); }} style={{ gap: 6, flexShrink: 0 }}>
                  <Plus size={16} aria-hidden="true" />
                  {t('addRoomBtn')}
                </button>
              )}
            </div>

            <SurveySummary survey={survey} entries={entries} onEditProperty={() => setPropertyOpen(true)} />

            {/* ── Section pods ─────────────────────────────────────────────────── */}
            {entries
              .filter(entry => !search.trim() ||
                entry.name.toLowerCase().includes(search.toLowerCase()) ||
                allItems.filter(i => i.entry_id === entry.id).some(i => i.description?.toLowerCase().includes(search.toLowerCase()))
              )
              .map((entry, idx) => (
                <SectionPod
                  key={entry.id}
                  entry={entry}
                  idx={idx}
                  allItems={allItems}
                  drawings={drawings}
                  canAdd={canAdd}
                  canEditFn={canEditEntry}
                  surveyId={id}
                  isReadOnly={isReadOnly}
                  isCollectiveFrozen={isCollectiveFrozen}
                  canInteract={!isDocLocked && (isOwner || isCollMember)}
                  isOpen={openPodIds.has(entry.id)}
                  onToggle={() => setOpenPodIds(prev => {
                    const next = new Set(prev);
                    next.has(entry.id) ? next.delete(entry.id) : next.add(entry.id);
                    return next;
                  })}
                  openMenuId={openPodMenuId}
                  onMenuToggle={setOpenPodMenuId}
                  onAddItem={eid => setAddItemEntryId(eid)}
                  onEditItem={item => setEditingItem(item)}
                  onRename={() => setEditingEntry({ id: entry.id, name: entry.name })}
                  onApplyTemplate={() => { if (!canUseTemplates) { openUpgrade(); return; } setModalEntry(entry); setShowApplyTemplate(true); }}
                  onMeasurements={() => { setModalEntry(entry); setMeasOpen(true); }}
                  onNotes={() => { setModalEntry(entry); setNotesOpen(true); }}
                  onMedia={() => { setModalEntry(entry); setMediaOpen(true); }}
                  onDrawings={() => { setModalEntry(entry); setDrawingsOpen(true); }}
                  onDeleteEntry={(isKollektivOwner || isOwner || isCollMember) ? () => handleDeleteEntry(entry) : undefined}
                  onAi={() => openAi(entry.id)}
                  onAccept={acceptItems}
                  onReject={rejectItems}
                  isNew={survey.status === 'reopened' && !!survey.done_at && new Date(entry.created_at) > new Date(survey.done_at)}
                />
              ))
            }

            {entries.length === 0 && (
              <div style={{ padding: '48px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.5)' }}>{ts('desktop.detailNoItems')}</span>
                {showAdd && (
                  <button className="dk-btn dk-btn-g" onClick={() => { if (!guardReadOnly()) setShowAddEntry(true); }} style={{ gap: 6 }}>
                    <Plus size={16} aria-hidden="true" />
                    {t('addRoomBtn')}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Hidden layout upload ───────────────────────────────────────────────── */}
      <input ref={layoutInputRef} type="file" accept="image/*" multiple style={{ display: 'none' }}
        onChange={e => { const raw = Array.from(e.target.files || []); e.target.value = ''; if (raw.length && enqueue) enqueue(raw, { surveyId: id, entryId: null, mediaType: 'layout' }); }}
      />

      {/* ── ⋯ Actions modal ───────────────────────────────────────────────────── */}
      <Modal isOpen={showMenu} onClose={() => setShowMenu(false)} title={ts('desktop.detailActionsTitle')} maxWidth="560px">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[
            { label: ts('desktop.detailEditClient'), icon: Edit3, onClick: () => { setShowMenu(false); if (isCollectiveFrozen) { openContactOwner(); return; } if (isReadOnly) { openUpgrade(); return; } setShowMetaDrawer(true); } },
            { label: ts('desktop.createQuote'), icon: FileText, onClick: () => { setShowMenu(false); if (isCollectiveFrozen) { openContactOwner(); return; } if (isReadOnly) { openUpgrade(); return; } router.push(p(`/ajanlatok/uj?from_survey=${id}`)); } },
            ...statusActions,
            ...(transfer.action ? [{ label: transfer.action.label, icon: ArrowRightLeft, onClick: () => { setShowMenu(false); transfer.action.run(); } }] : []),
            ...(!survey.is_seed ? [{ label: t('deleteBtn'), icon: Trash2, danger: true, onClick: () => { setShowMenu(false); handleDeleteSurvey(); } }] : []),
          ].map(action => (
            <button key={action.label} className="dk-sr"
              onClick={action.onClick}
              style={{ minHeight: 60, padding: '0 14px', borderRadius: 18, background: action.danger ? '#FDECEC' : '#F4F5F8', color: action.danger ? '#B71C1C' : '#0E1116', gap: 14, fontSize: 16, fontWeight: 700 }}>
              <action.icon size={22} aria-hidden="true" />
              {action.label}
            </button>
          ))}
        </div>
      </Modal>

      {/* ── Rename section modal ───────────────────────────────────────────────── */}
      <Modal isOpen={!!editingEntry} onClose={() => setEditingEntry(null)} title={ts('desktop.renameSection')} maxWidth="420px">
        {editingEntry && (
          <form onSubmit={async (e) => {
            e.preventDefault();
            const name = editingEntry.name.trim();
            if (!name) return;
            await updateSurveyEntry(id, editingEntry.id, { name });
            setEditingEntry(null);
          }}>
            <input maxLength={LIMIT.name}
              autoFocus
              className="dk-input"
              value={editingEntry.name}
              onChange={e => setEditingEntry(prev => ({ ...prev, name: e.target.value }))}
              style={{ width: '100%', marginBottom: 16, boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="dk-btn dk-btn-l" onClick={() => setEditingEntry(null)}>{t('cancelBtn')}</button>
              <button type="submit" className="dk-btn dk-btn-dark">{ts('desktop.renameSave')}</button>
            </div>
          </form>
        )}
      </Modal>

      {/* ── Add room modal ─────────────────────────────────────────────────────── */}
      <Modal isOpen={showAddEntry} onClose={() => setShowAddEntry(false)} title={t('newRoomHeader')} maxWidth="560px">
        {showAddEntry && (
          <EntryForm surveyId={id} onSave={(fields) => createSurveyEntry(id, fields)} onCancel={() => setShowAddEntry(false)} />
        )}
      </Modal>

      {/* ── Add item modal ─────────────────────────────────────────────────────── */}
      <AddItemModal
        isOpen={!!addItemEntryId}
        onClose={() => setAddItemEntryId(null)}
        surveyId={id}
        entryId={addItemEntryId}
      />

      {/* ── Edit item modal ────────────────────────────────────────────────────── */}
      <ItemEditModal
        item={editingItem}
        surveyId={id}
        isOpen={!!editingItem}
        onClose={() => setEditingItem(null)}
        onDuplicate={() => { handleDuplicate(editingItem); setEditingItem(null); }}
        onDelete={() => { handleDeleteItem(editingItem); setEditingItem(null); }}
      />

      {/* ── Delete item modal (Pods design) ───────────────────────────────────── */}
      <Modal isOpen={!!deleteItemModal} onClose={deleteItemLoading ? undefined : () => setDeleteItemModal(null)} maxWidth="420px">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
            <div style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 22, background: '#FDECEC', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Trash2 size={20} color="#B71C1C" aria-hidden="true" />
            </div>
            <div>
              <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, color: '#0E1116', letterSpacing: '-0.02em', marginBottom: 6 }}>
                {ts('desktop.detailDeleteItemConfirm')}
              </div>
              {deleteItemModal && (
                <p style={{ fontSize: 14, color: '#5A5F68', lineHeight: 1.5, margin: 0 }}>
                  <b style={{ color: '#0E1116' }}>{deleteItemModal.description}</b>
                  {deleteItemModal.quantity != null && (
                    <span> · {formatQuantity(deleteItemModal.quantity)} {deleteItemModal.unit || ''}</span>
                  )}
                </p>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="dk-btn dk-btn-l" onClick={() => setDeleteItemModal(null)} disabled={deleteItemLoading} style={{ flex: 1, justifyContent: 'center' }}>
              {ts('cancelAction')}
            </button>
            <button className="dk-btn" onClick={confirmDeleteItem} disabled={deleteItemLoading} style={{ flex: 1, justifyContent: 'center', background: '#B71C1C', color: '#fff', opacity: deleteItemLoading ? 0.6 : 1 }}>
              <Trash2 size={16} aria-hidden="true" />
              {deleteItemLoading ? ts('deletingAction') : ts('desktop.deleteAction')}
            </button>
          </div>
        </div>
      </Modal>

      {/* ── Measurements modal ────────────────────────────────────────────────── */}
      <Modal isOpen={measOpen} onClose={() => setMeasOpen(false)} title={ts('desktop.detailDimsTitle')} maxWidth="480px">
        {modalEntry && <SectionDimensionsContent key={modalEntry.id} entry={modalEntry} surveyId={id} canEdit={canEditEntry(modalEntry)} />}
      </Modal>

      {/* ── Notes modal ───────────────────────────────────────────────────────── */}
      <Modal isOpen={notesOpen} onClose={() => setNotesOpen(false)} title={ts('desktop.detailNotesTitle')} maxWidth="480px">
        {modalEntry && <SectionNotesContent key={modalEntry.id} entry={modalEntry} surveyId={id} canEdit={canEditEntry(modalEntry)} />}
      </Modal>

      {/* ── Media modal ───────────────────────────────────────────────────────── */}
      {modalEntry && (
        <SurveyMediaModal
          isOpen={mediaOpen}
          onClose={() => setMediaOpen(false)}
          surveyId={id}
          entryId={modalEntry.id}
          canEdit={canEditEntry(modalEntry)}
          canDelete={!isDocLocked && (isKollektivOwner || isOwner || (modalEntry?.created_by === currentUser?.id))}
          enqueue={canAdd ? enqueue : undefined}
          mediaItems={modalEntryMedia}
          pendingQueue={uploadQueue.filter(q => q.meta?.entryId === modalEntry.id && q.status !== 'done')}
        />
      )}

      {/* ── Drawings modal ────────────────────────────────────────────────────── */}
      {modalEntry && (
        <SurveyDrawingsModal
          isOpen={drawingsOpen}
          onClose={() => setDrawingsOpen(false)}
          surveyId={id}
          entryId={modalEntry.id}
          entryName={modalEntry.name}
          drawings={modalEntryDrawings}
          canAdd={!isReadOnly && !isCollectiveFrozen && !isDocLocked && (isKollektivOwner || isOwner || (modalEntry?.created_by === currentUser?.id))}
        />
      )}

      {/* ── Apply template modal ──────────────────────────────────────────────── */}
      <ApplyTemplateModal
        isOpen={showApplyTemplate}
        onClose={() => setShowApplyTemplate(false)}
        surveyId={id}
        entryId={modalEntry?.id}
      />

      {/* ── Survey meta drawer ────────────────────────────────────────────────── */}
      <MetaDrawer survey={survey} clients={clients} isOpen={showMetaDrawer} onClose={() => setShowMetaDrawer(false)} onSave={(fields) => updateSurvey(id, fields)} />

      {/* ── Confirm / Alert ───────────────────────────────────────────────────── */}
      <ConfirmModal isOpen={!!confirmModal} onClose={() => setConfirmModal(null)} onConfirm={() => confirmModal?.onConfirm()} title={confirmModal?.title || t('confirmTitle')} message={confirmModal?.message} confirmLabel={confirmModal?.confirmLabel} confirmStyle={confirmModal?.style} />
      <AlertModal isOpen={!!alertModal} onClose={() => setAlertModal(null)} message={alertModal?.message} />

      {aiEntryId && entries.some(e => e.id === aiEntryId) && (
        <AiItemsModal surveyId={id} entry={entries.find(e => e.id === aiEntryId)}
          hasItems={allItems.some(i => i.entry_id === aiEntryId)} onClose={() => setAiEntryId(null)} />
      )}
      {propertyOpen && (
        <PropertyModal survey={survey} canEdit={canEditMeta} canUseAI={canUseAI} onUpgrade={() => setUpgradeAi(true)}
          onSave={(fields) => updateSurvey(id, fields)} onClose={() => setPropertyOpen(false)} />
      )}
      <UpgradePrompt target="premium" isOpen={upgradeAi} onClose={() => setUpgradeAi(false)} />
      {transfer.element}

      {/* ── Layout analysis ───────────────────────────────────────────────────── */}
      <ConfirmModal isOpen={!!pendingAnalysisLayout} onClose={() => setPendingAnalysisLayout(null)} onConfirm={() => { setAnalyzeLayout(pendingAnalysisLayout); setPendingAnalysisLayout(null); }} title={t('analysisConfirmTitle')} message={t('analysisConfirmMsg')} confirmLabel={t('analysisConfirmYes')} cancelLabel={t('analysisConfirmSkip')} />
      {analyzeLayout && <LayoutAnalysisModal surveyId={id} layout={analyzeLayout} existingEntries={entries} onClose={() => setAnalyzeLayout(null)} onCreated={() => setAnalyzeLayout(null)} createSurveyEntry={createSurveyEntry} />}

      {/* ── Locked document modal ─────────────────────────────────────────────── */}
      <LockedDocumentModal isOpen={lockedModalOpen} documentType="survey" documentId={id} lockedReason={survey.locked_reason} transferAttempts={transferAttemptCount} onDelete={async () => { await deleteSurvey(id); router.push(p('/felmeres')); }} onUnlocked={() => setLockedModalOpen(false)} onKeepReadOnly={() => setLockedModalOpen(false)} />
    </div>
  );
}

export default function SurveyDetailDesktop() {
  return <ReadOnlyUpgradeProvider><SurveyDetailDesktopInner /></ReadOnlyUpgradeProvider>;
}
