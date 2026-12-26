'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import Modal from '@/components/Modal';
import UpgradeModal from '@/components/UpgradeModal';
import CollectiveSubscriptionModal from '@/components/CollectiveSubscriptionModal';
import { WorkspaceNotActivatedBanner, WorkspaceFrozenBanner } from '@/components/desktop/WorkspaceStatusBanners';
import TransferToCollectiveModal from '@/components/TransferToCollectiveModal';
import SurveyMediaModal from '@/components/survey/SurveyMediaModal';
import SurveyDrawingsModal from '@/components/survey/SurveyDrawingsModal';
import WorkspacePodStack from '@/components/desktop/WorkspacePodStack';
import { Search, Plus, Trash2, MoreHorizontal, Lock } from 'lucide-react';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';
import { LIMIT } from '@/lib/textLimits';
import SortSelect, { sortList } from '@/components/desktop/SortSelect';
import { useTransferRequests } from '@/hooks/useTransferRequests';
import { AlertModal } from '@/components/Modal';
import { useSurveySideData } from './desktop/useSurveySideData';
import SurveySidePanel from './desktop/SurveySidePanel';

const STATUS_FILTERS = [
  { key: 'active', label: 'filterActive' },
  { key: 'done', label: 'filterClosed' },
  { key: 'reopened', label: 'filterReopened' },
];

const surveyStatus = (s) => (s.archived_at ? 'archived' : s.status === 'done' || s.status === 'reopened' ? s.status : 'active');

const GRID = '20px 2.4fr 1.8fr 1.4fr 44px';

function fullDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' });
}

export default function SurveyListDesktop() {
  const t = useTranslations('surveys');
  const tCommon = useTranslations('common');
  const tm = useTranslations('mobilePods');
  const tp = useTranslations('projects');
  const router = useRouter();
  const {
    surveys, clients, quotes,
    deleteSurvey, isDemoMode, currentUser,
    contextSwitching, activeCollectiveId, collectives, dataReady,
  } = useApp();

  const navPrefix = isDemoMode ? '/demo' : '';
  const p = (path) => `${navPrefix}${path}`;

  const activeColl = (collectives || []).find(c => c.collective_id === activeCollectiveId);


  const [search, setSearch]           = useState('');
  const [filter, setFilter]           = useState('all');
  const [sort, setSort]               = useState('newest');
  const [notice, setNotice]           = useState(null);
  const { outgoingTransfers, addTransfer, retractTransfer } = useTransferRequests({ dataReady, isDemoMode });
  const [selectedId, setSelectedId]   = useState(null);
  const [deleteOpen, setDeleteOpen]       = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [transferOpen, setTransferOpen]   = useState(false);
  const [mediaOpen,  setMediaOpen]        = useState(false);
  const [drawingsOpen, setDrawingsOpen]   = useState(false);
  const [upgradeModal, setUpgradeModal]         = useState(null);
  const [collectiveModal, setCollectiveModal]   = useState(false);

  const isFrozen = activeColl?.status === 'frozen';

  const { allowed: canCreate, upgradeTarget } = useFeatureGate('document_create');
  const { allowed: canUseCollectives } = useFeatureGate('collective_access');

  const allSurveys = useMemo(() => surveys || [], [surveys]);

  const counts = useMemo(() => ({
    all:      allSurveys.length,
    noClient: allSurveys.filter(s => !s.client_id).length,
    hasQuote: allSurveys.filter(s => (quotes || []).some(q => q.survey_id === s.id && !q.deleted_at)).length,
    archived: allSurveys.filter(s => !!s.archived_at).length,
  }), [allSurveys, quotes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matching = allSurveys.filter(s => {
      const client = (clients || []).find(c => c.id === s.client_id);
      const matchQ = !q ||
        s.title?.toLowerCase().includes(q) ||
        client?.name?.toLowerCase().includes(q) ||
        s.location?.toLowerCase().includes(q);
      const matchF =
        filter === 'all'      ? true
        : filter === 'noClient' ? !s.client_id
        : filter === 'hasQuote' ? (quotes || []).some(q2 => q2.survey_id === s.id && !q2.deleted_at)
        : filter === 'archived' ? !!s.archived_at
        : surveyStatus(s) === filter;
      return matchQ && matchF;
    });
    return sortList(matching, sort, { title: s => s.title, date: s => s.date || s.created_at });
  }, [allSurveys, search, filter, sort, clients, quotes]);

  const selectedSurvey = allSurveys.find(s => s.id === selectedId) || null;
  const selectedClient = selectedSurvey
    ? (clients || []).find(c => c.id === selectedSurvey.client_id)
    : null;

  const { sideEntries, sideItems, sidePhotos, sideDrawings, setSidePhotos, setSideDrawings, isLoadingEntries } = useSurveySideData(selectedId);

  const handleDelete = async () => {
    if (!selectedSurvey) return;
    setDeleteLoading(true);
    try {
      await deleteSurvey(selectedSurvey.id, selectedSurvey);
      setSelectedId(null);
      setDeleteOpen(false);
    } finally {
      setDeleteLoading(false);
    }
  };

  const isOwner = (survey) =>
    survey.owner_id === currentUser?.id || survey.created_by === currentUser?.id;

  const pendingTransfer = selectedSurvey && outgoingTransfers.find(r => r.document_id === selectedSurvey.id);
  const revoke = async () => {
    try {
      await retractTransfer(pendingTransfer.id);
      setNotice({ variant: 'success', title: tp('retractedTitle'), message: tp('retractedMsg') });
    } catch (err) {
      setNotice({ variant: 'error', message: err.message });
    }
  };

  const canTransfer = selectedSurvey
    && !pendingTransfer
    && !selectedSurvey.is_seed
    && isOwner(selectedSurvey)
    && !selectedSurvey.collective_id
    && !selectedSurvey.is_read_only
    && !isDemoMode;

  return (
    <div className="dk-page dk-mod-surveys">

      {/* ── Header ──────────────────────────────────────────────────────────────── */}
      <header className="dk-mh">
        <span className="dk-gl" aria-hidden="true" />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="dk-kick">{t('desktop.kicker')}</span>
          <h1 className="dk-h1">{t('pageTitle')}</h1>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <label style={{ position: 'relative', display: 'block', width: 280 }}>
            <span style={{ position: 'absolute', left: 14, top: 12, color: '#5A5F68', display: 'flex', pointerEvents: 'none' }}>
              <Search size={20} aria-hidden="true" />
            </span>
            <input maxLength={LIMIT.search}
              type="search"
              className="dk-input"
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ paddingLeft: 42, width: '100%', borderRadius: 23, height: 44 }}
            />
          </label>
          {canCreate
            ? (
              <button
                className="dk-btn dk-btn-w"
                onClick={() => isFrozen ? setCollectiveModal(true) : router.push(p('/felmeres/uj'))}
              >
                <Plus size={20} aria-hidden="true" />
                {t('new')}
              </button>
            )
            : <UpgradePrompt target={upgradeTarget} variant="inline" />
          }
        </div>
      </header>

      {/* ── Body ────────────────────────────────────────────────────────────────── */}
      <div className="dk-body" style={{ background: 'var(--dk-deep)', padding: '16px 32px 24px' }}>
        <WorkspacePodStack>
          {ws => (<>
            {!ws?.isPersonal && ws?.status === 'not_activated' && <WorkspaceNotActivatedBanner />}
            {(ws?.isPersonal || ws?.status !== 'not_activated') && (
            <>
            {!ws?.isPersonal && ws?.status === 'frozen' && <WorkspaceFrozenBanner isOwner={ws?.role === 'owner'} />}
            {/* Filter chips + count */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: 8 }}>
                {[
                  { key: 'all',      label: `${t('desktop.filterAll')} (${counts.all})` },
                  { key: 'noClient', label: `${t('desktop.filterNoClient')} (${counts.noClient})` },
                  { key: 'hasQuote', label: `${t('desktop.filterHasQuote')} (${counts.hasQuote})` },
                  ...STATUS_FILTERS.map(s => ({ key: s.key, label: `${tm(s.label)} (${allSurveys.filter(x => surveyStatus(x) === s.key).length})` })),
                  { key: 'archived', label: `${t('desktop.filterArchive')} (${counts.archived})` },
                ].map(f => (
                  <button
                    key={f.key}
                    className="dk-chip"
                    onClick={() => setFilter(f.key)}
                    style={{
                      background: f.key === filter ? '#0A7F72' : '#F1F1F3',
                      color: f.key === filter ? '#fff' : '#0E1116',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, fontWeight: 600, color: '#5A5F68' }}>
                {t('desktop.shown', { shown: filtered.length, total: allSurveys.length })}
                <SortSelect value={sort} onChange={setSort} />
              </span>
            </div>

            {/* Two-panel layout */}
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>

              {/* Table card */}
              <section className="dk-card" style={{ flex: '1.7', minWidth: 0, paddingBottom: 6, overflow: 'hidden' }}>
                <div className="dk-th" style={{ gridTemplateColumns: GRID }}>
                  <span />
                  <span>{t('desktop.colName')}</span>
                  <span>{t('desktop.colClient')}</span>
                  <span>{t('desktop.colUpdated')}</span>
                  <span />
                </div>

                {filtered.map(survey => {
                  const client = (clients || []).find(c => c.id === survey.client_id);
                  const isSelected = survey.id === selectedId;
                  return (
                    <div
                      key={survey.id}
                      className="dk-tr"
                      onClick={() => router.push(p(`/felmeres/${survey.id}`))}
                      style={{ gridTemplateColumns: GRID, background: isSelected ? '#D9F2EE' : 'transparent', cursor: 'pointer' }}
                    >
                      <span style={{ minWidth: 0, display: 'flex', alignItems: 'center' }}>
                        <span style={{ width: 12, height: 12, borderRadius: 6, background: '#0A7F72', flexShrink: 0 }} />
                      </span>
                      <span style={{ minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: 6 }}>
                        {survey.is_read_only && <Lock size={13} style={{ flexShrink: 0, color: '#92400E', opacity: 0.8 }} aria-hidden="true" />}
                        <b>{survey.title}</b>
                      </span>
                      <span style={{ minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {client?.name || '—'}
                      </span>
                      <span style={{ minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {fullDate(survey.updated_at || survey.created_at)}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedId(isSelected ? null : survey.id); }}
                          style={{ width: 32, height: 32, borderRadius: 16, border: 0, background: '#1E3A8A', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                        >
                          <MoreHorizontal size={16} aria-hidden="true" />
                        </button>
                      </span>
                    </div>
                  );
                })}

                {filtered.length === 0 && (
                  <div style={{ padding: '32px 16px', textAlign: 'center', color: '#5A5F68', fontSize: 14, fontWeight: 600 }}>
                    {t('emptyTitleFiltered')}
                  </div>
                )}
              </section>

              {/* Side panel — only rendered when a survey is selected */}
              {selectedSurvey && (
                <SurveySidePanel
                  survey={selectedSurvey}
                  client={selectedClient}
                  entries={sideEntries}
                  items={sideItems}
                  isLoading={isLoadingEntries}
                  showActions={Boolean(canTransfer || pendingTransfer || isOwner(selectedSurvey))}
                  onClose={() => setSelectedId(null)}
                  onOpenRoom={(entryId) => router.push(p(`/felmeres/${selectedSurvey.id}/helyiseg/${entryId}`))}
                  onOpenMedia={() => setMediaOpen(true)}
                  onOpenDrawings={() => setDrawingsOpen(true)}
                  onRevoke={pendingTransfer ? revoke : null}
                  onTransfer={canTransfer ? () => (canUseCollectives ? setTransferOpen(true) : setUpgradeModal({ docType: 'survey' })) : null}
                  onDelete={isOwner(selectedSurvey) && !selectedSurvey.is_seed ? () => setDeleteOpen(true) : null}
                />
              )}
            </div>
          </>
          )}
          </>)}
        </WorkspacePodStack>
      </div>

      <Modal
        isOpen={deleteOpen}
        onClose={deleteLoading ? undefined : () => setDeleteOpen(false)}
        maxWidth="420px"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
            <div style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 22, background: '#FDECEC', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Trash2 size={20} color="#B71C1C" aria-hidden="true" />
            </div>
            <div>
              <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, color: '#0E1116', letterSpacing: '-0.02em', marginBottom: 6 }}>
                {t('deleteConfirmTitle')}
              </div>
              <p style={{ fontSize: 14, color: '#5A5F68', lineHeight: 1.6, margin: 0 }}>
                {selectedSurvey ? t('deleteConfirmMessage', { title: selectedSurvey.title, extra: '' }) : ''}
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="dk-btn dk-btn-l"
              onClick={() => setDeleteOpen(false)}
              disabled={deleteLoading}
              style={{ flex: 1, justifyContent: 'center' }}
            >
              {t('cancelAction')}
            </button>
            <button
              className="dk-btn"
              onClick={handleDelete}
              disabled={deleteLoading}
              style={{ flex: 1, justifyContent: 'center', background: '#B71C1C', color: '#fff', opacity: deleteLoading ? 0.6 : 1 }}
            >
              <Trash2 size={16} aria-hidden="true" />
              {deleteLoading ? t('deletingAction') : t('desktop.deleteAction')}
            </button>
          </div>
        </div>
      </Modal>

      <TransferToCollectiveModal
        isOpen={transferOpen}
        onClose={() => setTransferOpen(false)}
        documentType="survey"
        documentId={selectedSurvey?.id}
        documentTitle={selectedSurvey?.title}
        onSuccess={(data) => {
          if (data.moved) setSelectedId(null);
          else if (data.request) addTransfer(data.request);
        }}
      />

      <AlertModal isOpen={!!notice} onClose={() => setNotice(null)} variant={notice?.variant} title={notice?.title} message={notice?.message} />

      {selectedSurvey && (
        <SurveyMediaModal
          isOpen={mediaOpen}
          onClose={() => setMediaOpen(false)}
          surveyId={selectedSurvey.id}
          entryId={null}
          canEdit={isOwner(selectedSurvey) && !selectedSurvey?.is_read_only && !isFrozen}
          canDelete={isOwner(selectedSurvey)}
          mediaItems={sidePhotos}
          onUploaded={(newItems) => setSidePhotos(prev => [...prev, ...newItems])}
          onDeleted={(mediaId) => setSidePhotos(prev => prev.filter(m => m.id !== mediaId))}
        />
      )}

      {selectedSurvey && (
        <SurveyDrawingsModal
          isOpen={drawingsOpen}
          onClose={() => setDrawingsOpen(false)}
          surveyId={selectedSurvey.id}
          entryId={null}
          entryName={selectedSurvey.title}
          drawings={sideDrawings}
          canAdd={isOwner(selectedSurvey) && !selectedSurvey?.is_read_only && !isFrozen}
          onCreated={(d) => setSideDrawings(prev => [...prev, d])}
          onDeleted={(id) => setSideDrawings(prev => prev.filter(dr => dr.id !== id))}
        />
      )}
      <UpgradeModal isOpen={!!upgradeModal} onClose={() => setUpgradeModal(null)} docType={upgradeModal?.docType} />
      <CollectiveSubscriptionModal isOpen={collectiveModal} onClose={() => setCollectiveModal(false)} isOwner={activeColl?.role === 'owner'} />
    </div>
  );
}
