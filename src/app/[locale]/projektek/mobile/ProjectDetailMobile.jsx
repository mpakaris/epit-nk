'use client';

/**
 * P3–P8 — Project detail with tabs (mobile pods view)
 * Expenses / Diary / Payment plan / Portal as in-screen tabs
 */

import { portalLink, portalPreviewLink } from '@/lib/portalLink';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { formatMoney, formatDate, LABOUR_UNITS, UNIT_I18N, MAX_DIARY_PHOTOS } from '@/lib/constants';
import { normalizeHU } from '@/lib/utils';
import { calculateProjectFinancials } from '@/lib/calculations';
import { processMediaFile, prepareForOcr } from '@/lib/mediaGate';
import { MAX_INVOICE_PAGES } from '@/lib/invoiceGroups';
import { analyzeInvoicePages, stitchPages } from '@/lib/invoicePages';
import InvoicePagesTray from '@/components/mobile/InvoicePagesTray';
import AmountInput from '@/components/mobile/AmountInput';
import useOnline from '@/hooks/useOnline';
import { AlertModal } from '@/components/Modal';
import SectionModal from '@/app/[locale]/projektek/[id]/components/SectionModal';
import UpgradeModal from '@/components/UpgradeModal';
import { useReadOnlyUpgrade } from '@/hooks/useReadOnlyUpgrade';
import { ReadOnlyUpgradeProvider, ReadOnlyUpgradeMobileProvider } from '@/context/ReadOnlyUpgradeContext';
import Lightbox from '@/components/Lightbox';
import HistorySheet from '@/components/mobile/pods/HistorySheet';
import BottomSheet from '@/components/mobile/BottomSheet';
import { Paperclip, FileText, Send, Trash2, MoreHorizontal, MessageSquare } from 'lucide-react';
import ReadOnlyBanner from '@/components/ReadOnlyBanner';
import { MobileWorkspaceFrozenBanner } from '@/components/mobile/WorkspaceStatusBanners';
import Sheet from '@/components/mobile/Sheet';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { useDocumentTransfer } from '@/hooks/useDocumentTransfer';
import UpgradePrompt from '@/components/UpgradePrompt';
import { invoiceFileSrc } from '@/lib/invoiceFile';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

const PROJ_BG   = '#263248';
const PROJ_DEEP = '#0B0F17';
const CARD_SHADOW = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.70), 0 3px 6px -2px rgba(0,0,0,0.30)';

function generateVideoThumbnail(blobUrl) {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.src = blobUrl;
    const done = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 160; canvas.height = 160;
        canvas.getContext('2d').drawImage(video, 0, 0, 160, 160);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      } catch { resolve(null); }
      video.src = '';
    };
    video.addEventListener('seeked', done, { once: true });
    video.addEventListener('error', () => resolve(null), { once: true });
    video.addEventListener('loadedmetadata', () => { video.currentTime = 0.1; }, { once: true });
  });
}

function projectStatusStyle(status, t) {
  const s = status || 'active';
  const map = {
    active:  { bg: '#E7F4EC', fg: '#14532D', bar: '#2E9E5B', label: t('statusActive') },
    paused:  { bg: '#FFF1E0', fg: '#8A4200', bar: '#FF8A2B', label: t('statusPaused') },
    closed:  { bg: '#E3E7EE', fg: '#263248', bar: '#8A94A8', label: t('statusClosed') },
    expired: { bg: '#FDECEC', fg: '#9B1C1C', bar: '#D64545', label: t('statusExpired') },
  };
  return map[s] || map.active;
}

const CAT_COLORS = {
  material:  { bg: '#E4ECFA', fg: '#2B4C9B' },
  labour:    { bg: '#E2F3E8', fg: '#14532D' },
  equipment: { bg: '#FFF1E0', fg: '#8A4200' },
  delivery:  { bg: '#EDE7FB', fg: '#4A2796' },
  parking:   { bg: '#E0F2FE', fg: '#0369A1' },
  other:     { bg: '#F1F1F3', fg: '#2B3038' },
};

function InfoRow({ label, value }) {
  return (
    <span style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 15 }}>
      <span style={{ color: '#5A5F68', fontWeight: 600 }}>{label}</span>
      <span style={{ fontWeight: 700, textAlign: 'right' }}>{value || '—'}</span>
    </span>
  );
}

function SheetRowInline({ icon: iconKey, label, onClick, danger }) {
  const ICONS = {
    transfer: 'M7 17L17 7M9 7h8v8',
    revoke: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3',
    edit: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
    trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
    pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    play: 'M5 3l14 9-14 9z',
    close: 'M6 6l12 12M18 6L6 18',
    folder: 'M3 7h6l2 2h10v11H3z',
    link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
    check: 'M5 12l5 5 9-10',
    target: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01',
    hist: 'M4 12a8 8 0 108-8M4 4v5h5M12 8v4l3 2',
  };
  return (
    <button onClick={onClick} style={{ width: '100%', minHeight: 60, boxSizing: 'border-box', padding: '10px 14px', border: 0, borderRadius: 22, background: '#fff', color: danger ? '#B71C1C' : 'var(--m-ink)', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, fontSize: 16, fontWeight: 700, boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 12px 22px -18px rgba(14,17,22,0.35)', cursor: 'pointer' }}>
      <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: danger ? '#FDECEC' : '#F1F1F3', color: danger ? '#B71C1C' : '#1A1D23', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={ICONS[iconKey] || ''} /></svg>
      </span>
      {label}
    </button>
  );
}

function CloseBtn({ onClick }) {
  return (
    <button onClick={onClick} aria-label="Bezárás" style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer' }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
    </button>
  );
}

function CloseBtnDark({ onClick }) {
  return (
    <button onClick={onClick} aria-label="Bezárás" style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: '#EFEDE6', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer' }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
    </button>
  );
}

function InfoPod({ isOpen, onToggle, title, headerRight, action, children }) {
  return (
    <div style={{ boxSizing: 'border-box', borderRadius: 26, background: '#fff', boxShadow: CARD_SHADOW, overflow: 'hidden', color: 'var(--m-ink, #0E1116)' }}>
      <div style={{ width: '100%', minHeight: 64, boxSizing: 'border-box', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" onClick={onToggle} aria-expanded={isOpen}
          style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: 0 }}>
          <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#5A5F68', flexShrink: 0 }}>{title}</span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'flex-end' }}>{headerRight}</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5A5F68" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"
            style={{ flexShrink: 0, transition: 'transform .2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </button>
        {action}
      </div>
      {isOpen && (
        <div style={{ borderTop: '1px solid #EDEBE5', padding: '12px 16px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {children}
        </div>
      )}
    </div>
  );
}

function SectionPod({ isOpen, onToggle, title, summary, children }) {
  return (
    <div style={{ borderRadius: 26, background: PROJ_BG, overflow: 'hidden' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        style={{ width: '100%', minHeight: 56, boxSizing: 'border-box', padding: '12px 16px', border: 0, background: 'transparent', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' }}
      >
        <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', flex: 1 }}>
          {title}
        </span>
        {!isOpen && summary && (
          <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.55)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 160 }}>
            {summary}
          </span>
        )}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, transition: 'transform .2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
          <path d="M6 9l6 6 6-6"/>
        </svg>
      </button>
      <div className={`pod-anim${isOpen ? ' open' : ''}`}>
        <div>
          <div style={{ padding: '0 10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function CostChart({ events, target, userCurrency, t }) {
  const W = 300, H = 126;
  const PAD = { top: 18, right: 8, bottom: 34, left: 8 };
  const iW = W - PAD.left - PAD.right;
  const iH = H - PAD.top - PAD.bottom;

  if (events.length === 0) {
    return <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68', padding: '4px 0', display: 'block' }}>{t('costChartEmpty')}</span>;
  }

  const maxY = Math.max(...events.map(e => e.cumulative), target || 0) || 1;
  const toX = (i) => PAD.left + (events.length < 2 ? iW / 2 : (i / (events.length - 1)) * iW);
  const toY = (v) => PAD.top + iH - (v / maxY) * iH;

  const linePts = events.map((e, i) => `${toX(i)},${toY(e.cumulative)}`).join(' ');
  const fillD   = `M${toX(0)},${H - PAD.bottom} ${events.map((e, i) => `L${toX(i)},${toY(e.cumulative)}`).join(' ')} L${toX(events.length - 1)},${H - PAD.bottom} Z`;
  const targetY = target ? toY(target) : null;
  const last    = events[events.length - 1];
  const pct     = target ? Math.round((last.cumulative / target) * 100) : null;
  const over    = target && last.cumulative > target;

  // Date labels: up to 4 evenly distributed, deduped by month
  const fmtLabel = (dateStr) => {
    const d = new Date(dateStr + 'T12:00:00');
    return d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
  };
  const allSpanYears = (() => {
    const y0 = new Date(events[0].date + 'T12:00:00').getFullYear();
    const y1 = new Date(last.date + 'T12:00:00').getFullYear();
    return y0 !== y1;
  })();
  const labelCount = Math.min(4, events.length);
  const rawIndices = labelCount <= 1
    ? [0]
    : Array.from({ length: labelCount }, (_, k) => Math.round(k * (events.length - 1) / (labelCount - 1)));
  // Deduplicate by month string so we never print the same month twice
  const seen = new Set();
  const labelIndices = rawIndices.filter(i => {
    const key = events[i].date.slice(0, 7);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const baseline = H - PAD.bottom;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: H, overflow: 'visible' }}>
        {/* Baseline rule */}
        <line x1={PAD.left} y1={baseline} x2={W - PAD.right} y2={baseline}
          stroke="#D5D2C8" strokeWidth="1" />
        <path d={fillD} fill={over ? 'rgba(183,28,28,0.08)' : 'rgba(38,50,72,0.07)'} />
        <polyline points={linePts} fill="none" stroke={over ? '#B71C1C' : PROJ_BG} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {targetY != null && (
          <line x1={PAD.left} y1={targetY} x2={W - PAD.right} y2={targetY}
            stroke="#E06000" strokeWidth="1.5" strokeDasharray="5 3" />
        )}
        {events.map((e, i) => (
          <circle key={i} cx={toX(i)} cy={toY(e.cumulative)} r={i === events.length - 1 ? 4 : 2.5}
            fill={over ? '#B71C1C' : PROJ_BG} />
        ))}
        {/* Date labels */}
        {labelIndices.map(i => (
          <text
            key={i}
            x={toX(i)}
            y={baseline + 14}
            textAnchor={i === 0 ? 'start' : i === events.length - 1 ? 'end' : 'middle'}
            fontSize="9.5"
            fill="#8A8F97"
            fontFamily="var(--font-main, system-ui)"
            fontWeight="600"
          >
            {fmtLabel(events[i].date)}
          </text>
        ))}
      </svg>
      <div style={{ display: 'flex', gap: 8 }}>
        <div style={{ flex: 1, background: over ? '#FDECEC' : '#E3E7EE', borderRadius: 14, padding: '8px 12px' }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: over ? '#9B1C1C' : '#5A5F68', display: 'block' }}>{t('costChartSpent')}</span>
          <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.02em', fontSize: 18, color: over ? '#B71C1C' : PROJ_BG }}>{formatMoney(last.cumulative, userCurrency)}</b>
        </div>
        {target && (
          <div style={{ flex: 1, background: '#FFF1E0', borderRadius: 14, padding: '8px 12px' }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#8A4200', display: 'block' }}>{t('costChartTarget')}</span>
            <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.02em', fontSize: 18, color: '#E06000' }}>{pct}%</b>
          </div>
        )}
      </div>
    </div>
  );
}

function ProjectDetailMobileInner({ projectId }) {
  const t = useTranslations('projectDetail');
  const tProj = useTranslations('projects');
  const tProj2 = useTranslations('projects');
  const tDiary = useTranslations('diary');
  const tSD = useTranslations('surveyDetail');
  const router = useRouter();
  const isOnline = useOnline();
  const {
    projects = [], invoices = [], labourEntries = [],
    clients = [], currentUser, isDemoMode, userCurrency,
    collectives: userMemberships = [], deleteProject,
    diaryEntriesByProject = {}, fetchDiaryEntries,
    deleteInvoice: ctxDeleteInvoice, deleteLabourEntry: ctxDeleteLabourEntry,
    quotes = [], quoteEntries = [], refreshSupabaseData,
    createInvoice, uploadInvoiceImage, projectRooms = [],
    createDiaryEntry, uploadDiaryPhotos,
    createProjectRoom, updateProjectRoom, deleteProjectRoom,
  } = useApp();

  const navPrefix = isDemoMode ? '/demo' : '';
  const p = useCallback((path) => `${navPrefix}${path}`, [navPrefix]);

  const scrollRef    = useRef(null);
  const cameraRef    = useRef(null);
  const galleryRef   = useRef(null);
  const [compactBar, setCompactBar] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => setCompactBar(el.scrollTop > 80);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const [openSectionPods, setOpenSectionPods] = useState({ overview: false, sections: false, expenses: true, diary: false, payments: false });
  const [openSectionSheet, setOpenSectionSheet] = useState(null); // room object
  const toggleSectionPod = (key) => setOpenSectionPods(prev => ({ overview: false, sections: false, expenses: false, diary: false, payments: false, [key]: !prev[key] }));
  const [openPods, setOpenPods] = useState({ client: false, info: false, costTarget: false, chart: false, invoices: true, labour: false, diary: false, payments: false, portal: false });
  const [projHistory, setProjHistory] = useState(null);
  const [histLoading, setHistLoading] = useState(false);
  const togglePod = (key) => setOpenPods(prev => ({ client: false, info: false, costTarget: false, chart: false, invoices: false, labour: false, diary: false, payments: false, portal: false, [key]: !prev[key] }));
  const [mode, setMode] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', clientId: '', startDate: '', endDate: '' });
  const [savingEdit, setSavingEdit] = useState(false);
  const [costTargetInput, setCostTargetInput] = useState('');
  const [alertModal, setAlertModal] = useState({ open: false, message: '' });
  const { handleError: handleReadOnly, handleResponse, guardReadOnly: _guard, openUpgrade, openContactOwner } = useReadOnlyUpgrade();
  const [copiedLink, setCopiedLink] = useState(false);
  const { allowed: canPortal } = useFeatureGate('client_portal');
  const [portalGate, setPortalGate] = useState(false);
  const [statusReason, setStatusReason] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [labourSearch, setLabourSearch] = useState('');
  const [diarySearch, setDiarySearch] = useState('');
  const [diarySheet, setDiarySheet] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('sheet') === 'diary') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDiarySheet(true);
      router.replace(`/projektek/${projectId}`, { scroll: false });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [paymentSheet, setPaymentSheet] = useState(false);
  const [paymentForm, setPaymentForm] = useState({ label: '', amount: '', due_date: '', note: '' });
  const [paymentFile, setPaymentFile] = useState(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [contextMenuItem, setContextMenuItem] = useState(null);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState(null);
  const [sendConfirmItem, setSendConfirmItem] = useState(null);
  const [editPaymentItem, setEditPaymentItem] = useState(null);
  const [editPaymentStatus, setEditPaymentStatus] = useState('');
  const [editPaymentNote, setEditPaymentNote] = useState('');
  const [editPaymentSaving, setEditPaymentSaving] = useState(false);
  const [invoiceSendEmail, setInvoiceSendEmail] = useState('');
  const [sendingItemId, setSendingItemId] = useState(null);
  const [noteItem, setNoteItem] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const paymentFileRef = useRef(null);
  const [diaryForm, setDiaryForm] = useState({ title: '', date: '', workType: '', body: '', internalNote: '', isPublic: false });
  const [diaryFiles, setDiaryFiles] = useState([]);
  const [diaryPreviews, setDiaryPreviews] = useState([]);
  const [savingDiary, setSavingDiary] = useState(false);
  const diaryCameraRef    = useRef(null);
  const detailCameraRef   = useRef(null);
  const detailGalleryRef  = useRef(null);
  const [detailPhotoUploading, setDetailPhotoUploading] = useState(false);
  const diaryGalleryRef = useRef(null);
  const [invSearch, setInvSearch] = useState('');
  const [invCatFilter, setInvCatFilter] = useState(null);
  const [invUploaderFilter, setInvUploaderFilter] = useState(null);
  const [invShowCount, setInvShowCount] = useState(5);
  const [diaryShowCount, setDiaryShowCount] = useState(5);
  const [expandedInvId, setExpandedInvId] = useState(null);
  const [invDetailSheet, setInvDetailSheet] = useState(null);
  const [invDetailDesc, setInvDetailDesc] = useState('');
  const [invDetailCat, setInvDetailCat] = useState('material');
  const [invDetailValueHuf, setInvDetailValueHuf] = useState('');
  const [invDetailRoomId, setInvDetailRoomId] = useState('');
  const [savingInvDetail, setSavingInvDetail] = useState(false);
  const [deletingInvImage, setDeletingInvImage] = useState(false);
  const [expandedLabourId, setExpandedLabourId] = useState(null);
  const [expandedDiaryId, setExpandedDiaryId] = useState(null);
  const [locallyDeletedDiaryIds, setLocallyDeletedDiaryIds] = useState(new Set());
  const [diaryDetailSheet, setDiaryDetailSheet] = useState(null);
  const [diaryDetailTitle, setDiaryDetailTitle] = useState('');
  const [diaryDetailBody, setDiaryDetailBody] = useState('');
  const [diaryDetailWorkType, setDiaryDetailWorkType] = useState('');
  const [diaryDetailInternalNote, setDiaryDetailInternalNote] = useState('');
  const [diaryDetailIsPublic, setDiaryDetailIsPublic] = useState(true);
  const [savingDiaryDetail, setSavingDiaryDetail] = useState(false);
  const [lightboxDiary, setLightboxDiary] = useState(null); // { photos, startIndex }
  const [lightboxDiaryDraft, setLightboxDiaryDraft] = useState(null); // { items, startIndex } for draft gallery
  const [lightboxInv, setLightboxInv] = useState(null);
  const [lightboxPreview, setLightboxPreview] = useState(null); // blob URL for add-invoice sheet
  const [labourSheet, setLabourSheet] = useState(false);
  const [labourForm, setLabourForm] = useState({ work_type: '', date: '', end_date: '', unit: 'h', quantity: 0, unit_price: '', notes: '', counts_as_expense: true });
  const [savingLabour, setSavingLabour] = useState(false);
  const [paymentPlan, setPaymentPlan] = useState([]);
  const [loadingPayment, setLoadingPayment] = useState(false);
  const [shareLinks, setShareLinks] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [editingSection, setEditingSection] = useState(null);
  const [confirmDeleteSection, setConfirmDeleteSection] = useState(null);
  const [invoiceSheet, setInvoiceSheet] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('sheet') === 'invoice') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setInvoiceSheet(true);
      router.replace(`/projektek/${projectId}`, { scroll: false });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [invoiceItems, setInvoiceItems] = useState([]);
  const [invoicePages, setInvoicePages] = useState([]);   // photos waiting for analysis
  const [pagesBusy, setPagesBusy] = useState(false);
  const [pagesSeparate, setPagesSeparate] = useState(false);
  const [savingInvoices, setSavingInvoices] = useState(false);
  const [invoiceSheetMode, setInvoiceSheetMode] = useState('project'); // 'project' | 'client'
  const [sendInvoiceSheet, setSendInvoiceSheet] = useState(null); // invoice object
  const [sendCustomMsg, setSendCustomMsg] = useState('');
  const [sendToEmail, setSendToEmail] = useState('');
  const [sendingInvoice, setSendingInvoice] = useState(false);
  const [previewHtml, setPreviewHtml] = useState(null);
  const [approvingInvoiceId, setApprovingInvoiceId] = useState(null);
  const [togglingInvStatusId, setTogglingInvStatusId] = useState(null);

  const project = useMemo(() => (projects || []).find(pr => pr.id === projectId), [projects, projectId]);
  const transfer = useDocumentTransfer({ documentType: 'project', doc: project, onUpgrade: openUpgrade });
  const client = useMemo(() => clients.find(c => c.id === project?.client_id), [clients, project]);

  const memberRole = useMemo(() => {
    if (!project?.collective_id) return null;
    const mem = (userMemberships || []).find(m => m.collective_id === project.collective_id);
    return mem?.role || null;
  }, [project, userMemberships]);

  const isOwner = project ? (project.owner_id === currentUser?.id || project.created_by === currentUser?.id) : false;
  const isKollektivOwner = memberRole === 'owner';
  const { allowed: hasPremium } = useFeatureGate('ai_prompts');
  const isReadOnly  = !!project?.is_read_only;
  const isCollectiveFrozen = !!project?.collective_id && (userMemberships || []).find(m => m.collective_id === project.collective_id)?.status === 'frozen';
  const guardReadOnly = (flag = isReadOnly || isCollectiveFrozen) => {
    if (!flag) return false;
    if (isCollectiveFrozen) { openContactOwner(); } else { openUpgrade(); }
    return true;
  };
  const canOwnerAct = (isOwner || isKollektivOwner) && !isReadOnly && !isCollectiveFrozen;
  const isMember = !!project?.collective_id && !(isOwner || isKollektivOwner);
  const isClosed = project?.status === 'closed' || project?.status === 'expired';
  const showOwnerActions = (isOwner || isKollektivOwner) && !isClosed;

  const projInvoices       = useMemo(() => (invoices || []).filter(inv => inv.project_id === projectId && !inv.deleted_at), [invoices, projectId]);
  const projCostInvoices   = useMemo(() => projInvoices.filter(inv => inv.invoice_target !== 'client'), [projInvoices]);
  const projClientInvoices = useMemo(() => projInvoices.filter(inv => inv.invoice_target === 'client'), [projInvoices]);
  const filteredInvoices = useMemo(() => {
    setInvShowCount(5);
    let list = projCostInvoices;
    if (invCatFilter) list = list.filter(inv => inv.category === invCatFilter);
    if (invUploaderFilter) list = list.filter(inv => inv.uploader_name === invUploaderFilter);
    if (invSearch.trim()) {
      const q = normalizeHU(invSearch);
      list = list.filter(inv =>
        normalizeHU(inv.description).includes(q) ||
        normalizeHU(inv.uploader_name).includes(q)
      );
    }
    return list;
  }, [projCostInvoices, invCatFilter, invUploaderFilter, invSearch]);
  const filteredClientInvoices = useMemo(() => {
    let list = projClientInvoices;
    if (isMember) list = list.filter(inv => inv.uploaded_by === currentUser?.id);
    return list;
  }, [projClientInvoices, isMember, currentUser]);
  const usedInvCats = ['material', 'labour', 'equipment', 'delivery', 'parking', 'other'];
  const invUploaders = useMemo(() => {
    const seen = new Map();
    projCostInvoices.forEach(inv => { if (inv.uploader_name && !seen.has(inv.uploader_name)) seen.set(inv.uploader_name, true); });
    return [...seen.keys()];
  }, [projCostInvoices]);
  const projLabour = useMemo(() => (labourEntries || []).filter(le => le.project_id === projectId && !le.deleted_at), [labourEntries, projectId]);
  const filteredLabour = useMemo(() => {
    if (!labourSearch.trim()) return projLabour;
    const q = normalizeHU(labourSearch);
    return projLabour.filter(le =>
      normalizeHU(le.labour_type).includes(q) ||
      normalizeHU(le.description || le.notes).includes(q)
    );
  }, [projLabour, labourSearch]);
  const diaryEntries = useMemo(() => ((diaryEntriesByProject || {})[projectId] || []).filter(e => !locallyDeletedDiaryIds.has(e.id)), [diaryEntriesByProject, projectId, locallyDeletedDiaryIds]);
  const filteredDiary = useMemo(() => {
    setDiaryShowCount(5);
    const active = diaryEntries
      .filter(e => !e.deleted_at)
      .sort((a, b) => {
        const d = (b.entry_date || b.created_at || '').localeCompare(a.entry_date || a.created_at || '');
        return d !== 0 ? d : (b.created_at || '').localeCompare(a.created_at || '');
      });
    if (!diarySearch.trim()) return active;
    const q = normalizeHU(diarySearch);
    return active.filter(e =>
      normalizeHU(e.title).includes(q) ||
      normalizeHU(e.work_type).includes(q) ||
      normalizeHU(e.body).includes(q)
    );
  }, [diaryEntries, diarySearch]);

  const financials = useMemo(() => {
    if (!project) return { totalExpenses: 0, totalLabour: 0 };
    return calculateProjectFinancials(project, projCostInvoices, projLabour);
  }, [project, projCostInvoices, projLabour]);

  const sectionCosts = useMemo(() => {
    const byRoom = {};
    for (const inv of projCostInvoices) {
      const key = inv.room_id || 'general';
      byRoom[key] = (byRoom[key] || 0) + Number(inv.value_huf || 0);
    }
    for (const le of projLabour) {
      if (le.counts_as_expense === false) continue;
      const key = le.room_id || 'general';
      byRoom[key] = (byRoom[key] || 0) + Number(le.value_huf || 0);
    }
    return byRoom;
  }, [projCostInvoices, projLabour]);

  const sectionCounts = useMemo(() => {
    const byRoom = {};
    for (const inv of projCostInvoices) {
      const key = inv.room_id || 'general';
      if (!byRoom[key]) byRoom[key] = { inv: 0, lab: 0 };
      byRoom[key].inv++;
    }
    for (const le of projLabour) {
      const key = le.room_id || 'general';
      if (!byRoom[key]) byRoom[key] = { inv: 0, lab: 0 };
      byRoom[key].lab++;
    }
    return byRoom;
  }, [projCostInvoices, projLabour]);

  const totalSpent = (projCostInvoices.reduce((s, inv) => s + Number(inv.value_huf || 0), 0)) + (projLabour.filter(le => le.counts_as_expense !== false).reduce((s, le) => s + Number(le.value_huf || 0), 0));
  // Split invoices: labour-category goes to the Labour card (user's earnings),
  // everything else (material, equipment, etc.) goes to the Costs card.
  const totalInvoiceCosts  = projCostInvoices.filter(inv => inv.category !== 'labour').reduce((s, inv) => s + Number(inv.value_huf || 0), 0);
  const totalInvoiceLabour = projCostInvoices.filter(inv => inv.category === 'labour').reduce((s, inv) => s + Number(inv.value_huf || 0), 0);
  const linkedQuote = useMemo(() => {
    const qId = project?.quote_id || project?.linked_quote_id;
    if (!qId) return null;
    return (quotes || []).find(q => q.id === qId) || null;
  }, [project, quotes]);

  const linkedOfferSubtotal = useMemo(() => {
    if (!linkedQuote) return null;
    return (quoteEntries || [])
      .filter(e => e.quote_id === linkedQuote.id)
      .reduce((s, e) => s + Number(e.amount_huf || 0), 0);
  }, [linkedQuote, quoteEntries]);

  const chartEvents = useMemo(() => {
    const all = [
      ...projCostInvoices.map(inv => ({ date: inv.date || inv.created_at?.slice(0, 10), value: Number(inv.value_huf || 0) })),
      ...projLabour.map(le => ({ date: le.date || le.created_at?.slice(0, 10), value: Number(le.value_huf || 0) })),
    ].filter(e => e.date && e.value > 0).sort((a, b) => a.date.localeCompare(b.date));
    let cum = 0;
    return all.map(e => ({ date: e.date, cumulative: cum += e.value }));
  }, [projCostInvoices, projLabour]);

  const chartTarget = linkedOfferSubtotal != null ? linkedOfferSubtotal : (project?.cost_target || null);

  // Load payment plan when pod is opened
  useEffect(() => {
    if (!openSectionPods.payments || !projectId) return;
    const load = async () => {
      setLoadingPayment(true);
      try {
        const res = await apiFetch(`/api/payment-plan?project_id=${projectId}`);
        const d = res.ok ? await res.json() : { items: [] };
        setPaymentPlan(d.items || []);
      } catch { /* ignore */ } finally { setLoadingPayment(false); }
    };
    load();
  }, [openSectionPods.payments, projectId]);


  // Load diary entries once per project (fetchDiaryEntries is not memoized — omit from deps)
  useEffect(() => {
    if (projectId && fetchDiaryEntries) {
      fetchDiaryEntries(projectId).catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const reloadRooms = useCallback(() => {
    if (!projectId) return;
    apiFetch(`/api/projects/${projectId}/rooms`)
      .then(r => r.ok ? r.json() : { rooms: [] })
      .then(d => setRooms(d.rooms || []))
      .catch(() => {});
  }, [projectId]);

  useEffect(() => { reloadRooms(); }, [reloadRooms]);

  const handleSaveSection = useCallback(async (fields) => {
    if (editingSection) {
      await updateProjectRoom(projectId, editingSection.id, fields);
    } else {
      await createProjectRoom(projectId, { ...fields, sort_order: rooms.length });
    }
    reloadRooms();
  }, [editingSection, projectId, rooms.length, updateProjectRoom, createProjectRoom, reloadRooms]);

  const handleDeleteSection = useCallback(async (room) => {
    await deleteProjectRoom(projectId, room.id);
    reloadRooms();
  }, [projectId, deleteProjectRoom, reloadRooms]);

  const handleCopyPortalLink = async () => {
    if (!client?.id) return;
    if (!canPortal) { setPortalGate(true); return; }
    const url = portalLink(window.location.origin, client.email);
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleStatusChange = async (newStatus) => {
    if (guardReadOnly()) return;
    if (!statusReason.trim()) {
      setAlertModal({ open: true, message: t('statusReasonRequired') });
      return;
    }
    setSavingStatus(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus, status_reason: statusReason.trim() }),
      });
      setSavingStatus(false);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      setMode(null);
      setStatusReason('');
    } finally {
      setSavingStatus(false);
    }
  };

  const CAT_OPTIONS = [
    { id: 'material',  label: tProj2('catMaterial'),  bg: '#E4ECFA', fg: '#2B4C9B' },
    { id: 'labour',    label: tProj2('catLabour'),    bg: '#E2F3E8', fg: '#14532D' },
    { id: 'equipment', label: tProj2('catTools'),     bg: '#FFF1E0', fg: '#8A4200' },
    { id: 'delivery',  label: tProj2('catDelivery'),  bg: '#EDE7FB', fg: '#4A2796' },
    { id: 'parking',   label: tProj2('catParking'),   bg: '#E0F2FE', fg: '#0369A1' },
    { id: 'other',     label: tProj2('catOther'),     bg: '#F1F1F3', fg: '#2B3038' },
  ];

  const newInvoiceItem = (overrides = {}) => ({
    localId: `${Date.now()}_${Math.random().toString(36).slice(2)}`,
    file: null, previewUrl: null, status: 'ready',
    valueHuf: '', category: 'material', description: '',
    roomId: '', foreignCurrency: false, ocrValue: null,
    aiLineItems: null, aiTotal: null, aiCurrency: 'HUF', descriptionSuggestion: '',
    // line-item fields (manual entry only)
    qty: 1, unit: 'db', unitPrice: '',
    // invoice metadata
    invoiceNumber: '', kelteDatum: '', teljesitesDatum: '', fizetesiDatum: '', paymentType: '',
    ...overrides,
  });

  const updateInvoiceItem = (localId, changes) =>
    setInvoiceItems(prev => prev.map(i => i.localId === localId ? { ...i, ...changes } : i));

  const removeInvoiceItem = (localId) => {
    setInvoiceItems(prev => {
      const item = prev.find(i => i.localId === localId);
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      return prev.filter(i => i.localId !== localId);
    });
  };

  const processInvoiceItem = async (localId, file) => {
    updateInvoiceItem(localId, { status: 'processing' });
    try {
      const ocrResult = hasPremium ? await prepareForOcr(file) : null;
      const [ocrData, aiData] = ocrResult
        ? await Promise.all([
            ocrResult.type === 'image'
              ? apiFetch('/api/ocr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imageUrl: ocrResult.dataUrl }) }).then(r => r.json()).catch(() => null)
              : Promise.resolve(null),
            apiFetch('/api/invoice-ai', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(ocrResult.type === 'image' ? { imageBase64: ocrResult.dataUrl } : { pdfText: ocrResult.text }),
            }).then(r => r.json()).catch(() => null),
          ])
        : [null, null];
      const update = { status: 'ready' };
      if (aiData?.lineItems?.length > 0) {
        const currency = aiData.currency || 'HUF';
        update.aiLineItems = aiData.lineItems; update.aiTotal = aiData.grandTotal || 0;
        update.aiCurrency = currency; update.foreignCurrency = currency !== 'HUF';
        if (aiData.grandTotal > 0 && currency === 'HUF') update.valueHuf = Math.round(aiData.grandTotal).toString();
        const names = aiData.lineItems.map(i => i.name).filter(Boolean);
        if (names.length) update.descriptionSuggestion = update.description = names.slice(0, 3).join(', ');
      }
      if (!update.valueHuf && ocrData?.suggestedValue > 0) {
        update.valueHuf = ocrData.suggestedValue.toString(); update.ocrValue = ocrData.suggestedValue;
      }
      // Populate invoice metadata from OCR
      if (aiData?.invoiceNumber) update.invoiceNumber = aiData.invoiceNumber;
      if (aiData?.kelteDatum)      update.kelteDatum      = aiData.kelteDatum;
      if (aiData?.teljesitesDatum) update.teljesitesDatum = aiData.teljesitesDatum;
      if (aiData?.fizetesiDatum)   update.fizetesiDatum   = aiData.fizetesiDatum;
      if (aiData?.paymentType)     update.paymentType     = aiData.paymentType;
      updateInvoiceItem(localId, update);
    } catch { updateInvoiceItem(localId, { status: 'error' }); }
  };

  const handleInvoiceFiles = async (files) => {
    // Photos are collected first, so that a long invoice can be shot in several parts. PDFs go straight on.
    const photos = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (photos.length) setInvoicePages(prev => [...prev, ...photos].slice(0, MAX_INVOICE_PAGES));
    const newItems = Array.from(files).filter(f => !f.type.startsWith('image/')).map(f => newInvoiceItem({ file: f, previewUrl: URL.createObjectURL(f), status: 'pending' }));
    setInvoiceItems(prev => [...prev, ...newItems]);
    for (const item of newItems) await processInvoiceItem(item.localId, item.file);
  };

  const analyzePages = async () => {
    setPagesBusy(true);
    try {
      const { groups, error } = await analyzeInvoicePages(invoicePages, hasPremium ? 'auto' : pagesSeparate ? 'each' : 'one', hasPremium);
      const items = await Promise.all(groups.map(async (g) => {
        const file = await stitchPages(g.files);
        return newInvoiceItem({ file, previewUrl: URL.createObjectURL(file), joined: g.files.length > 1, ...g.fields });
      }));
      setInvoiceItems(prev => [...prev, ...items]);
      setInvoicePages([]);
      if (error) setAlertModal({ open: true, message: error });
    } catch {
      setAlertModal({ open: true, message: tProj2('ocrFailed') });
    }
    setPagesBusy(false);
  };

  const closeInvoiceSheet = () => {
    setInvoiceSheet(false); setInvoiceItems([]); setInvoicePages([]); setPagesSeparate(false); setInvoiceSheetMode('project');
  };

  const handleInvoiceSubmit = async () => {
    if (guardReadOnly()) return;
    if (!invoiceItems.length) return;
    if (invoiceItems.some(i => i.status === 'processing' || i.status === 'pending')) {
      setAlertModal({ open: true, message: tProj2('processingOcr') }); return;
    }
    if (invoiceItems.find(i => {
      const isManual = !i.file;
      if (isManual) return !(Number(i.qty) > 0 && Number(i.unitPrice) > 0);
      return !(Number(i.valueHuf) > 0);
    })) {
      setAlertModal({ open: true, message: tProj2('invoiceAmountHint') }); return;
    }
    setSavingInvoices(true);
    try {
      const failed = [];
      for (const item of invoiceItems) {
        try {
          let imageUrl = null, storagePath = null;
          if (item.file) {
            // A joined picture is already compressed, and shrinking it would blur it
            const compressed = item.joined ? item.file : await processMediaFile(item.file);
            ({ imageUrl, storagePath } = await uploadInvoiceImage(compressed));
          }
          const isManual = !item.file;
          const computedValue = isManual && item.qty && item.unitPrice
            ? Math.round(Number(item.qty) * Number(item.unitPrice))
            : Math.round(Number(item.valueHuf));
          await createInvoice({
            projectId,
            valueHuf: computedValue,
            category: item.category,
            description: item.description.trim(),
            imageUrl: imageUrl || null, storagePath: storagePath || null,
            roomId: item.roomId || null,
            aiLineItems: item.aiLineItems?.length > 0 ? item.aiLineItems : null,
            aiTotal: item.aiTotal || null,
            ocrSuggestedValue: item.ocrValue,
            ...(isManual ? { quantity: Number(item.qty) || null, unit: item.unit || null, unitPrice: parseFloat(item.unitPrice) || null } : {}),
            invoiceNumber:    item.invoiceNumber?.trim() || null,
            kelteDatum:       item.kelteDatum || null,
            teljesitesDatum:  item.teljesitesDatum || null,
            fizetesiDatum:    item.fizetesiDatum || null,
            paymentType:      item.paymentType || null,
            invoiceTarget:    invoiceSheetMode === 'client' ? 'client' : 'cost',
          });
        } catch { failed.push(item.file?.name || '?'); }
      }
      setSavingInvoices(false);
      if (failed.length) { setAlertModal({ open: true, message: tProj2('ocrFailed') }); }
      else closeInvoiceSheet();
    } finally {
      setSavingInvoices(false);
    }
  };

  const openEditSheet = () => {
    setEditForm({
      name: project.name || '',
      clientId: project.client_id || '',
      startDate: project.start_date || '',
      endDate: project.end_date || '',
    });
    setMode('edit');
  };

  const handleSaveEdit = async () => {
    if (guardReadOnly()) return;
    if (!editForm.name.trim()) return;
    setSavingEdit(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editForm.name.trim(),
          client_id: editForm.clientId || null,
          start_date: editForm.startDate || null,
          end_date: editForm.endDate || null,
        }),
      });
      setSavingEdit(false);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      setMode(null);
      await refreshSupabaseData();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveCostTarget = async () => {
    if (guardReadOnly()) return;
    const val = parseFloat(costTargetInput.replace(/\s/g, '').replace(',', '.'));
    if (!val || val <= 0) return;
    const res = await apiFetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cost_target: Math.round(val) }),
    });
    if (!res.ok) {
      const { absorbed, error } = await handleResponse(res);
      if (absorbed) return;
      setAlertModal({ open: true, message: error || t('saveError') });
      return;
    }
    setMode(null);
    await refreshSupabaseData();
  };

  const handleDeleteProject = async () => {
    setMode(null);
    const res = await apiFetch(`/api/projects/${projectId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const { absorbed, error } = await handleResponse(res);
      if (absorbed) return;
      setAlertModal({ open: true, message: error || t('deleteError') });
      return;
    }
    router.push(p('/projektek'));
  };

  const handleDeleteInvoice = async (invoiceId) => {
    const res = await apiFetch(`/api/invoices/${invoiceId}`, { method: 'DELETE' });
    if (!res.ok) {
      const { absorbed, error } = await handleResponse(res);
      if (absorbed) return;
      setAlertModal({ open: true, message: error || t('deleteError') });
      return;
    }
    refreshSupabaseData?.();
  };

  const openInvoiceDetail = useCallback((inv) => {
    setInvDetailSheet(inv);
    setInvDetailDesc(inv.description || '');
    setInvDetailCat(inv.category || 'material');
    setInvDetailValueHuf(String(inv.value_huf || ''));
    setInvDetailRoomId(inv.room_id || '');
  }, []);

  const handleSaveInvDetail = async () => {
    if (!invDetailSheet) return;
    setSavingInvDetail(true);
    try {
      const res = await apiFetch(`/api/invoices/${invDetailSheet.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: invDetailDesc.trim() || null, category: invDetailCat, value_huf: Math.round(Number(invDetailValueHuf)) || invDetailSheet.value_huf, room_id: invDetailRoomId || null }),
      });
      setSavingInvDetail(false);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      refreshSupabaseData?.();
      setInvDetailSheet(null);
    } finally {
      setSavingInvDetail(false);
    }
  };

  const handleDeleteInvImage = async () => {
    if (!invDetailSheet || deletingInvImage) return;
    setDeletingInvImage(true);
    try {
      const res = await apiFetch(`/api/invoices/${invDetailSheet.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_url: null, storage_path: null }),
      });
      setDeletingInvImage(false);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      setInvDetailSheet(prev => ({ ...prev, image_url: null, storage_path: null }));
      refreshSupabaseData?.();
    } finally {
      setDeletingInvImage(false);
    }
  };

  const handleApproveInvoice = async (invoiceId) => {
    setApprovingInvoiceId(invoiceId);
    try {
      const res = await apiFetch(`/api/invoices/${invoiceId}/approve`, { method: 'POST' });
      setApprovingInvoiceId(null);
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({}));
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      refreshSupabaseData?.();
      setInvDetailSheet(null);
    } finally {
      setApprovingInvoiceId(null);
    }
  };

  const handleToggleInvStatus = async (inv) => {
    const nextStatus = inv.invoice_status === 'paid' ? 'unpaid' : 'paid';
    setTogglingInvStatusId(inv.id);
    try {
      const res = await apiFetch(`/api/invoices/${inv.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoice_status: nextStatus }),
      });
      setTogglingInvStatusId(null);
      if (!res.ok) return;
      refreshSupabaseData?.();
      setInvDetailSheet(prev => prev?.id === inv.id ? { ...prev, invoice_status: nextStatus } : prev);
    } finally {
      setTogglingInvStatusId(null);
    }
  };

  const handleSendInvoice = async ({ invoiceId, preview = false }) => {
    if (!preview) setSendingInvoice(true);
    const res = await apiFetch(`/api/invoices/${invoiceId}/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        preview,
        custom_message: sendCustomMsg.trim() || undefined,
        to_email: sendToEmail.trim() || undefined,
      }),
    });
    if (!preview) setSendingInvoice(false);
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({}));
      setAlertModal({ open: true, message: error || t('saveError') });
      return;
    }
    if (preview) {
      const { html } = await res.json();
      setPreviewHtml(html);
      return;
    }
    setAlertModal({ open: true, message: t('sendSuccessMsg'), variant: 'success' });
    refreshSupabaseData?.();
    setSendInvoiceSheet(null);
    setSendCustomMsg('');
    setSendToEmail('');
    setPreviewHtml(null);
    setInvDetailSheet(null);
  };

  const openDiaryDetail = useCallback((entry) => {
    setDiaryDetailSheet(entry);
    setDiaryDetailTitle(entry.title || '');
    setDiaryDetailBody(entry.body || '');
    setDiaryDetailWorkType(entry.work_type || '');
    setDiaryDetailInternalNote(entry.internal_note || '');
    setDiaryDetailIsPublic(entry.is_public !== false);
  }, []);

  const handleSaveDiaryDetail = async () => {
    if (!diaryDetailSheet || !diaryDetailTitle.trim()) return;
    setSavingDiaryDetail(true);
    try {
      const res = await apiFetch(`/api/diary/${diaryDetailSheet.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: diaryDetailTitle.trim(),
          body: diaryDetailBody.trim() || null,
          work_type: diaryDetailWorkType.trim() || null,
          internal_note: diaryDetailInternalNote.trim() || null,
          is_public: diaryDetailIsPublic,
        }),
      });
      setSavingDiaryDetail(false);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      refreshSupabaseData?.();
      setDiaryDetailSheet(null);
    } finally {
      setSavingDiaryDetail(false);
    }
  };

  const handleDeleteDiaryEntry = async (entryId) => {
    const res = await apiFetch(`/api/diary/${entryId}`, { method: 'DELETE' });
    if (!res.ok) {
      const { absorbed, error } = await handleResponse(res);
      if (absorbed) return;
      setAlertModal({ open: true, message: error || t('deleteError') });
      return;
    }
    setLocallyDeletedDiaryIds(prev => new Set([...prev, entryId]));
    refreshSupabaseData?.();
  };

  const handleDeleteLabour = async (labourId) => {
    const res = await apiFetch(`/api/labour-entries/${labourId}`, { method: 'DELETE' });
    if (!res.ok) {
      const { absorbed, error } = await handleResponse(res);
      if (absorbed) return;
      setAlertModal({ open: true, message: error || t('deleteError') });
      return;
    }
    refreshSupabaseData?.();
  };

  const closePaymentSheet = () => {
    setPaymentSheet(false);
    setPaymentForm({ label: '', amount: '', due_date: '', note: '' });
    setPaymentFile(null);
  };

  const handleAddPayment = async (andSend = false) => {
    if (guardReadOnly()) return;
    if (!paymentForm.label.trim() || !(Number(paymentForm.amount) > 0)) return;
    setSavingPayment(true);
    try {
      // 1. Create item
      const createRes = await apiFetch('/api/payment-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: projectId,
          label:      paymentForm.label.trim(),
          amount_huf: Math.round(Number(paymentForm.amount)),
          due_date:   paymentForm.due_date || null,
          note:       paymentForm.note.trim() || null,
        }),
      });
      if (!createRes.ok) {
        const { absorbed, error } = await handleResponse(createRes);
        if (absorbed) return;
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      let { item } = await createRes.json();
      item = { ...item, files: [] };

      // 2. Upload file if one was chosen
      if (paymentFile) {
        const fd = new FormData();
        fd.append('file', paymentFile);
        const uploadRes = await apiFetch(`/api/payment-plan/${item.id}/files`, { method: 'POST', body: fd });
        if (uploadRes.ok) {
          const { file: uploaded } = await uploadRes.json();
          item = { ...item, files: [uploaded] };
        }
      }

      // 3. Send to client if requested (and a file was successfully uploaded)
      if (andSend && item.files.length > 0) {
        const sendRes = await apiFetch(`/api/payment-plan/${item.id}/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        if (sendRes.ok) {
          const { item: sent } = await sendRes.json();
          item = { ...sent, files: item.files };
              } else {
          const { absorbed: sendAbsorbed, error: sendError } = await handleResponse(sendRes);
          if (!sendAbsorbed) setAlertModal({ open: true, message: sendError || t('saveError') });
        }
      }

      setPaymentPlan(prev => [...prev, item]);
      closePaymentSheet();
    } finally {
      setSavingPayment(false);
    }
  };


  const handleSendPaymentItem = async (itemId, toEmail) => {
    if (guardReadOnly()) return;
    setSendingItemId(itemId);
    try {
      const res = await apiFetch(`/api/payment-plan/${itemId}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toEmail ? { to_email: toEmail } : {}),
      });
      setSendingItemId(null);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      const { item } = await res.json();
      setPaymentPlan(prev => prev.map(i => i.id === itemId ? { ...item } : i));
    } finally {
      setSendingItemId(null);
    }
  };

  const handleSaveNote = async () => {
    if (guardReadOnly()) return;
    if (!noteItem) return;
    setSavingNote(true);
    try {
      const res = await apiFetch(`/api/payment-plan/${noteItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: noteText.trim() || null }),
      });
      setSavingNote(false);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      setPaymentPlan(prev => prev.map(i => i.id === noteItem.id ? { ...i, note: noteText.trim() || null } : i));
      setNoteItem(null);
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeletePaymentItem = async (itemId) => {
    const res = await apiFetch(`/api/payment-plan/${itemId}`, { method: 'DELETE' });
    if (!res.ok) {
      const { absorbed, error } = await handleResponse(res);
      if (absorbed) return;
      setAlertModal({ open: true, message: error || t('deleteError') });
      return;
    }
    setPaymentPlan(prev => prev.filter(i => i.id !== itemId));
  };

  const openEditPayment = (item) => {
    setEditPaymentItem(item);
    setEditPaymentStatus(item.status || 'pending');
    setEditPaymentNote(item.note || '');
  };

  const handleSaveEditPayment = async () => {
    if (!editPaymentItem) return;
    setEditPaymentSaving(true);
    try {
      const res = await apiFetch(`/api/payment-plan/${editPaymentItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: editPaymentStatus, note: editPaymentNote.trim() || null }),
      });
      setEditPaymentSaving(false);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      const { item } = await res.json();
      setPaymentPlan(prev => prev.map(i => i.id === editPaymentItem.id ? { ...i, ...item, files: editPaymentItem.files } : i));
      setEditPaymentItem(null);
    } finally {
      setEditPaymentSaving(false);
    }
  };

  const handleAddDiary = async () => {
    if (guardReadOnly()) return;
    if (!diaryForm.title.trim()) return;
    setSavingDiary(true);
    try {
      let photoIds = [];
      if (diaryFiles.length > 0) {
        const uploaded = await uploadDiaryPhotos(projectId, diaryFiles, false);
        photoIds = uploaded.map(p => p.id);
      }
      await createDiaryEntry({
        projectId,
        title: diaryForm.title.trim(),
        body: diaryForm.body.trim() || undefined,
        entryDate: diaryForm.date || new Date().toISOString().slice(0, 10),
        photoIds,
        workType: diaryForm.workType.trim() || undefined,
        internalNote: diaryForm.internalNote.trim() || undefined,
        isPublic: diaryForm.isPublic,
      });
      setDiarySheet(false);
      setDiaryForm({ title: '', date: '', workType: '', body: '', internalNote: '', isPublic: false });
      setDiaryFiles([]);
      setDiaryPreviews([]);
    } catch (err) {
      if (handleReadOnly(err)) return;
      setAlertModal({ open: true, message: err.message || t('saveError') });
    } finally {
      setSavingDiary(false);
    }
  };

  const handleAddLabour = async () => {
    if (guardReadOnly()) return;
    if (!labourForm.work_type || !(labourForm.quantity > 0) || !labourForm.unit_price) return;
    setSavingLabour(true);
    try {
      const res = await apiFetch('/api/labour-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id:        projectId,
          work_type:         labourForm.work_type,
          date:              labourForm.date || new Date().toISOString().slice(0, 10),
          end_date:          labourForm.end_date || null,
          unit:              labourForm.unit,
          quantity:          Number(labourForm.quantity),
          unit_price:        Number(labourForm.unit_price),
          notes:             labourForm.notes || null,
          counts_as_expense: labourForm.counts_as_expense,
        }),
      });
      setSavingLabour(false);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        setAlertModal({ open: true, message: error || t('saveError') });
        return;
      }
      setLabourSheet(false);
      setLabourForm({ work_type: '', date: '', end_date: '', unit: 'h', quantity: 0, unit_price: '', notes: '', counts_as_expense: true });
      refreshSupabaseData?.();
    } finally {
      setSavingLabour(false);
    }
  };

  const handleMarkPaymentPaid = async (itemId) => {
    const res = await apiFetch(`/api/payment-plan/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'paid' }),
    });
    if (!res.ok) {
      const { absorbed, error } = await handleResponse(res);
      if (absorbed) return;
      setAlertModal({ open: true, message: error || t('saveError') });
      return;
    }
    setPaymentPlan(prev => prev.map(i => i.id === itemId ? { ...i, status: 'paid', paid_at: new Date().toISOString() } : i));
  };

  if (!project) {
    return (
      <div className="m-screen-2 m-scroll" style={{ background: PROJ_DEEP, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16, padding: 24 }}>
        <span style={{ fontSize: 17, fontWeight: 700 }}>{tProj('notFound')}</span>
        <button onClick={() => router.push(p('/projektek'))} style={{ height: 52, padding: '0 20px', border: 0, borderRadius: 26, background: '#fff', color: 'var(--m-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>{tProj('back')}</button>
      </div>
    );
  }

  const st = projectStatusStyle(project.status, tProj);
  const inputStyle = { width: '100%', boxSizing: 'border-box', height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: 'var(--m-ink)', boxShadow: '0 1px 0 rgba(14,17,22,0.05)', outline: 0 };

  return (
    <div className="pod-screen-dark m-screen-2" style={{ background: PROJ_DEEP, color: '#fff' }}>
      {!isOnline && (
        <div style={{ position: 'sticky', top: 0, zIndex: 30, background: '#B71C1C', color: '#fff', padding: '10px 16px', fontSize: 14, fontWeight: 700, textAlign: 'center' }}>
          {tProj('offlineBanner')}
        </div>
      )}

      {/* Compact sticky header */}
      <div style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 28, background: PROJ_BG, padding: '10px 16px', paddingTop: 'max(10px, env(safe-area-inset-top))', display: 'flex', alignItems: 'center', gap: 10, borderRadius: '0 0 22px 22px', boxShadow: '0 4px 20px rgba(0,0,0,0.3)', transform: compactBar && !mode ? 'translateY(0)' : 'translateY(-110%)', transition: 'transform 0.22s cubic-bezier(0.4,0,0.2,1)', pointerEvents: compactBar && !mode ? 'auto' : 'none' }}>
        <button aria-label={tProj('back')} onClick={() => router.push(p('/projektek'))} style={{ flexShrink: 0, width: 40, height: 40, border: 0, borderRadius: 20, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
        </button>
        <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#fff' }}>{project?.name}</span>
        <button aria-label={t('actionsMenuLabel')} onClick={() => setMode('menu')} style={{ flexShrink: 0, width: 40, height: 40, border: 0, borderRadius: 20, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>
        </button>
      </div>

      <div ref={scrollRef} className="m-scroll" style={{ paddingBottom: !isClosed ? 'calc(env(safe-area-inset-bottom) + 140px)' : 'calc(env(safe-area-inset-bottom) + 100px)', background: 'var(--m-canvas)' }}>

        {/* Header */}
        <header style={{ position: 'relative', overflow: 'hidden', boxSizing: 'border-box', padding: 'max(18px, env(safe-area-inset-top)) 16px 20px', borderRadius: '0 0 32px 32px', background: PROJ_BG, color: '#fff', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.08)' }} />
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button aria-label={tProj('back')} onClick={() => router.push(p('/projektek'))} style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
            <span style={{ height: 32, padding: '0 12px', borderRadius: 16, fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', background: st.bg, color: st.fg }}>{st.label}</span>
            <button aria-label={t('actionsMenuLabel')} onClick={() => setMode('menu')} style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>
            </button>
          </div>
          <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {project.name}
          </h1>
          <span style={{ position: 'relative', fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.80)' }}>
            {[client?.name, project.location].filter(Boolean).join(' · ')}
          </span>

          {/* Financial summary — 3 cards: Costs / Labour / Target */}
          <div style={{ position: 'relative', display: 'flex', gap: 8 }}>
            {[
              {
                label: t('totalExpenses'),
                val:   formatMoney(totalInvoiceCosts, userCurrency),
              },
              {
                label: t('totalLabour'),
                val:   formatMoney(totalInvoiceLabour, userCurrency),
              },
              {
                label: linkedOfferSubtotal != null ? t('linkedOfferSubtotal') : t('costTargetLabel'),
                val:   linkedOfferSubtotal != null
                  ? formatMoney(linkedOfferSubtotal, userCurrency)
                  : project.cost_target != null
                    ? formatMoney(project.cost_target, userCurrency)
                    : '—',
              },
            ].map(({ label, val }) => (
              <div key={label} style={{ flex: 1, boxSizing: 'border-box', padding: '10px 12px', borderRadius: 18, background: 'rgba(255,255,255,0.12)' }}>
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.70)', display: 'block' }}>{label}</span>
                <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.02em', fontSize: 18 }}>{val}</b>
              </div>
            ))}
          </div>
        </header>

        {/* Read-only banner (subscription downgrade) */}
        {isReadOnly && <div style={{ padding: '0 16px 0' }}><ReadOnlyBanner /></div>}
        {isCollectiveFrozen && !isReadOnly && (
          <div style={{ padding: '0 16px 0' }}>
            <MobileWorkspaceFrozenBanner isOwner={isKollektivOwner || isOwner} />
          </div>
        )}

        {/* Closed banner */}
        {isClosed && (
          <div style={{ boxSizing: 'border-box', padding: '12px 16px', borderRadius: 22, background: '#FDECEC', color: '#9B1C1C', display: 'flex', gap: 12, alignItems: 'center', fontSize: 14, fontWeight: 700 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M6 11h12v9H6zM9 11V8a3 3 0 016 0v3"/></svg>
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block' }}>{t('closedBanner')}</span>
              <span style={{ fontSize: 12, fontWeight: 600 }}>{t('closedBannerSub')}</span>
            </span>
          </div>
        )}

        {/* Contributor note */}
        {isMember && (
          <div style={{ boxSizing: 'border-box', padding: '12px 16px', borderRadius: 22, background: '#E5EAF2', color: '#263248', display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }}><path d="M8 8a4 4 0 108 0 4 4 0 10-8 0M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>
            <span>{t('contributorCannotEditOthers')}</span>
          </div>
        )}

        {/* Pods */}
        <div style={{ padding: '14px 16px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>

          {/* ── Overview ── */}
          <SectionPod
            isOpen={openSectionPods.overview}
            onToggle={() => toggleSectionPod('overview')}
            title={t('sectionOverview')}
            summary={null}
          >

          {/* Pod: Client */}
          <InfoPod
            isOpen={openPods.client}
            onToggle={() => togglePod('client')}
            title={t('clientSection')}
            headerRight={client
              ? <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--m-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 150 }}>{client.name}</span>
              : <span style={{ fontSize: 14, fontWeight: 600, color: '#8A8F97' }}>—</span>}
          >
            {client ? (
              <>
                <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ flexShrink: 0, width: 48, height: 48, borderRadius: 24, background: '#E3E7EE', color: PROJ_BG, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M8 8a4 4 0 108 0 4 4 0 10-8 0M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>
                  </span>
                  <span style={{ flex: 1, display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
                    <b style={{ fontSize: 17 }}>{client.name}</b>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#5A5F68' }}>{client.email || client.phone || ''}</span>
                  </span>
                </span>
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <button onClick={handleCopyPortalLink} style={{ flex: 1, height: 48, border: 0, borderRadius: 24, background: '#C2C9D6', color: PROJ_BG, fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/></svg>
                    {copiedLink ? t('linkCopied') : t('portalCopyLink')}
                  </button>
                  <button disabled={!client.email} onClick={() => window.open(portalPreviewLink(client.email), '_blank')} style={{ opacity: client.email ? 1 : 0.4, flex: 1, height: 48, border: 0, borderRadius: 24, background: PROJ_BG, color: '#fff', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                    {t('portalOpenPortal')}
                  </button>
                </div>
              </>
            ) : (
              <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68' }}>{t('portalNoClient')}</span>
            )}
          </InfoPod>

          {/* Pod: Project info */}
          <InfoPod
            isOpen={openPods.info}
            onToggle={() => togglePod('info')}
            title={t('podProjectInfo')}
            headerRight={
              <span style={{ fontSize: 13, fontWeight: 600, color: '#8A8F97', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 160 }}>
                {project.location || project.work_type || (project.start_date ? formatDate(project.start_date) : '')}
              </span>
            }
          >
            {project.start_date && <InfoRow label={tProj('startLabel')} value={formatDate(project.start_date)} />}
            {project.end_date && <InfoRow label={tProj('endLabel')} value={formatDate(project.end_date)} />}
            {project.location && <InfoRow label={tProj('locationLabel')} value={project.location} />}
            {project.work_type && <InfoRow label={tProj('workTypeLabel')} value={project.work_type} />}
            {linkedQuote && <InfoRow label={t('linkedOfferSubtotal')} value={`${linkedQuote.title} · ${formatMoney(linkedOfferSubtotal, userCurrency)}`} />}
            {project.description && <span style={{ fontSize: 14, fontWeight: 500, color: '#4A4F57', lineHeight: 1.5 }}>{project.description}</span>}
            {showOwnerActions && (
              <button onClick={() => { if (guardReadOnly()) return; openEditSheet(); }} style={{ marginTop: 4, height: 48, border: 0, borderRadius: 24, background: PROJ_BG, color: '#fff', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/></svg>
                {t('editProject')}
              </button>
            )}
          </InfoPod>

          {/* Pod: Cost target */}
          <InfoPod
            isOpen={openPods.costTarget}
            onToggle={() => togglePod('costTarget')}
            title={t('costTargetLabel')}
            headerRight={
              chartTarget
                ? <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--m-ink)' }}>{formatMoney(chartTarget, userCurrency)}</span>
                : <span style={{ fontSize: 13, fontWeight: 600, color: '#8A8F97' }}>—</span>
            }
          >
            {linkedQuote ? (
              <>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 14, background: '#E3E7EE' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={PROJ_BG} strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M7 3h7l4 4v14H7zM14 3v5h4"/></svg>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', display: 'block', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('costTargetFromOffer')}</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: PROJ_BG, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>{linkedQuote.title}</span>
                  </span>
                  <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.02em', fontSize: 17, flexShrink: 0, color: PROJ_BG }}>{formatMoney(linkedOfferSubtotal, userCurrency)}</b>
                </span>
                <button onClick={() => router.push(p(`/ajanlatok/${linkedQuote.id}`))} style={{ height: 48, border: 0, borderRadius: 24, background: '#C2C9D6', color: PROJ_BG, fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                  {t('linkedOfferSubtotal')}
                </button>
              </>
            ) : (
              <>
                {project.cost_target != null
                  ? <InfoRow label={t('costTargetLabel')} value={formatMoney(project.cost_target, userCurrency)} />
                  : <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68' }}>{t('costTargetNone')}</span>
                }
                {showOwnerActions && (
                  <button onClick={() => { if (guardReadOnly()) return; setCostTargetInput(project.cost_target != null ? String(project.cost_target) : ''); setMode('costTarget'); }} style={{ marginTop: 4, height: 48, border: 0, borderRadius: 24, background: PROJ_BG, color: '#fff', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 22a10 10 0 100-20 10 10 0 000 20zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01"/></svg>
                    {t('setCostTarget')}
                  </button>
                )}
              </>
            )}
          </InfoPod>

          {/* Pod: Cost chart */}
          <InfoPod
            isOpen={openPods.chart}
            onToggle={() => togglePod('chart')}
            title={t('podCostChart')}
            headerRight={
              chartTarget
                ? <span style={{ fontSize: 13, fontWeight: 700, color: chartEvents.length > 0 && chartEvents[chartEvents.length - 1]?.cumulative > chartTarget ? '#B71C1C' : '#5A5F68' }}>
                    {chartEvents.length > 0 ? `${Math.round((chartEvents[chartEvents.length - 1].cumulative / chartTarget) * 100)}%` : '0%'}
                  </span>
                : null
            }
          >
            <CostChart events={chartEvents} target={chartTarget} userCurrency={userCurrency} t={t} />
          </InfoPod>

          </SectionPod>

          {/* ── Sections ── */}
          <SectionPod
            isOpen={openSectionPods.sections}
            onToggle={() => toggleSectionPod('sections')}
            title={t('sectionSections')}
            summary={null}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {/* General section — always present */}
              {(() => {
                const cost    = sectionCosts['general'] || 0;
                const counts  = sectionCounts['general'] || { inv: 0, lab: 0 };
                const hasItems = counts.inv > 0 || counts.lab > 0;
                return (
                  <button type="button"
                    onClick={() => setOpenSectionSheet({ id: 'general', name: t('sectionGeneral') })}
                    style={{ width: '100%', background: '#fff', borderRadius: 16, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: CARD_SHADOW, border: 0, textAlign: 'left', cursor: 'pointer' }}>
                    <span style={{ flexShrink: 0, width: 32, height: 32, borderRadius: 10, background: '#F1F1F3', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#5A5F68' }}>0</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)' }}>{t('sectionGeneral')}</div>
                      {hasItems && (
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68', marginTop: 2 }}>
                          {counts.inv > 0 && t('sectionInvCount', { count: counts.inv })}
                          {counts.inv > 0 && counts.lab > 0 && ' · '}
                          {counts.lab > 0 && t('sectionLabCount', { count: counts.lab })}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--m-ink)' }}>{formatMoney(cost, userCurrency)}</div>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8F97" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
                    </div>
                  </button>
                );
              })()}
              {/* Named rooms — tap to open Sheet with assigned items */}
              {rooms.map((room, idx) => {
                const cost    = sectionCosts[room.id] || 0;
                const counts  = sectionCounts[room.id] || { inv: 0, lab: 0 };
                const quoted  = room.quoted_amount_net;
                const overBudget = quoted != null && cost > quoted;
                const hasItems   = counts.inv > 0 || counts.lab > 0;
                return (
                  <button key={room.id} type="button"
                    onClick={() => setOpenSectionSheet(room)}
                    style={{ width: '100%', background: '#fff', borderRadius: 16, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: CARD_SHADOW, border: 0, textAlign: 'left', cursor: 'pointer' }}>
                    <span style={{ flexShrink: 0, width: 32, height: 32, borderRadius: 10, background: '#F1F1F3', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#5A5F68' }}>
                      {idx + 1}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {room.name}{room.size_m2 ? ` · ${room.size_m2} m²` : ''}
                      </div>
                      {quoted != null ? (
                        <div style={{ fontSize: 12, fontWeight: 700, color: overBudget ? '#DC2626' : '#16A34A', marginTop: 2 }}>
                          {t('sectionPlanned')} {formatMoney(quoted, userCurrency)}
                        </div>
                      ) : hasItems ? (
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68', marginTop: 2 }}>
                          {counts.inv > 0 && t('sectionInvCount', { count: counts.inv })}
                          {counts.inv > 0 && counts.lab > 0 && ' · '}
                          {counts.lab > 0 && t('sectionLabCount', { count: counts.lab })}
                        </div>
                      ) : null}
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: overBudget ? '#DC2626' : 'var(--m-ink)', flexShrink: 0 }}>
                      {formatMoney(cost, userCurrency)}
                    </div>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8F97" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                      <path d="M9 6l6 6-6 6"/>
                    </svg>
                  </button>
                );
              })}
            </div>
            {!isClosed && !isCollectiveFrozen && !isReadOnly && (
              <button onClick={() => { if (guardReadOnly()) return; setEditingSection(null); setSectionModalOpen(true); }} style={{ marginTop: 4, height: 48, border: 0, borderRadius: 24, background: '#C2C9D6', color: PROJ_BG, fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', width: '100%' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                {t('addSectionBtn')}
              </button>
            )}
          </SectionPod>

          {/* ── Expenses ── */}
          <SectionPod
            isOpen={openSectionPods.expenses}
            onToggle={() => toggleSectionPod('expenses')}
            title={t('sectionExpenses')}
            summary={totalSpent > 0 ? formatMoney(totalSpent, userCurrency) : null}
          >

          {/* Invoices */}
          <div style={{ background: '#fff', borderRadius: 20, boxShadow: CARD_SHADOW, overflow: 'hidden', color: 'var(--m-ink)', padding: projCostInvoices.length === 0 ? '0 16px' : '8px 16px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {projCostInvoices.length === 0 ? (
              <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68', display: 'block', textAlign: 'center', padding: '16px 0' }}>{t('noInvoices')}</span>
            ) : (() => {
              const CAT_LABEL = {
                material: tProj('catMaterial'), labour: tProj('catLabour'), equipment: tProj('catTools'),
                delivery: tProj('catDelivery'), parking: tProj('catParking'), other: tProj('catOther'),
              };
              const isCollective = !!project?.collective_id;
              return (
                <>
                  {/* Search */}
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#8A8F97', display: 'flex', pointerEvents: 'none' }} aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 11a7 7 0 1014 0 7 7 0 10-14 0M20 20l-4-4"/></svg>
                    </span>
                    <input maxLength={LIMIT.search}
                      type="search"
                      value={invSearch}
                      onChange={e => setInvSearch(e.target.value)}
                      placeholder={tProj('invoiceSearch')}
                      style={{ width: '100%', boxSizing: 'border-box', height: 44, border: 'none', borderRadius: 22, background: '#fff', paddingLeft: 36, paddingRight: 12, fontSize: 14, fontWeight: 500, color: 'var(--m-ink)', outline: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
                    />
                  </div>

                  {/* Category filter chips */}
                  <div className="scroll-x-hidden" style={{ display: 'flex', gap: 6, paddingBottom: 2 }}>
                      {[null, ...usedInvCats].map(cat => {
                        const on = invCatFilter === cat;
                        const cc = cat ? CAT_COLORS[cat] || CAT_COLORS.other : null;
                        return (
                          <button key={cat ?? 'all'} type="button" onClick={() => setInvCatFilter(cat)}
                            style={{ flexShrink: 0, height: 32, padding: '0 12px', border: 'none', borderRadius: 16, background: on ? (cc?.fg || PROJ_BG) : '#fff', color: on ? '#fff' : '#4A4F57', fontSize: 12, fontWeight: 700, cursor: 'pointer', boxShadow: on ? 'none' : '0 2px 8px rgba(0,0,0,0.08)' }}>
                            {cat ? CAT_LABEL[cat] : tProj('filterAll')}
                          </button>
                        );
                      })}
                    </div>

                  {/* Uploader filter chips — collective only, when >1 person */}
                  {isCollective && invUploaders.length > 1 && (
                    <div className="scroll-x-hidden" style={{ display: 'flex', gap: 6, paddingBottom: 2 }}>
                      {[null, ...invUploaders].map(name => {
                        const on = invUploaderFilter === name;
                        return (
                          <button key={name ?? 'all'} type="button" onClick={() => setInvUploaderFilter(name)}
                            style={{ flexShrink: 0, height: 32, padding: '0 12px', border: 'none', borderRadius: 16, background: on ? PROJ_BG : '#fff', color: on ? '#fff' : '#4A4F57', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, boxShadow: on ? 'none' : '0 2px 8px rgba(0,0,0,0.08)' }}>
                            {!name && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M8 8a4 4 0 108 0 4 4 0 10-8 0M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>
                            )}
                            {name ?? tProj('filterAll')}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Invoice list — 5 newest, then "show more" */}
                  {filteredInvoices.length === 0 ? (
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#8A8F97', display: 'block', textAlign: 'center', padding: '16px 0' }}>{t('noInvoices')}</span>
                  ) : <div className="scroll-x-hidden" style={{ display: 'flex', flexDirection: 'column' }}>{filteredInvoices.slice(0, invShowCount).map(inv => {
                    const cc = CAT_COLORS[inv.category] || CAT_COLORS.other;
                    const isExpanded = expandedInvId === inv.id;
                    const hasImage = !!inv.image_url;
                    const subtitle = [
                      CAT_LABEL[inv.category],
                      inv.date ? formatDate(inv.date) : null,
                      isCollective && inv.uploader_name ? inv.uploader_name : null,
                    ].filter(Boolean).join(' · ');
                    return (
                      <article key={inv.id}>
                        <button
                          type="button"
                          onClick={() => openInvoiceDetail(inv)}
                          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px', border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer', borderRadius: 12 }}
                        >
                          <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 12, background: cc.bg, color: cc.fg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M7 3h7l4 4v14H7zM14 3v5h4"/></svg>
                          </span>
                          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <b style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--m-ink)' }}>{inv.description || '—'}</b>
                              {(isOwner || isKollektivOwner) && inv.is_approved === false && (
                                <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, background: '#FEF3C7', color: '#92400E', borderRadius: 6, padding: '1px 6px' }}>{t('pendingApprovalBadge')}</span>
                              )}
                              {inv.sent_to_client_at && (
                                <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, background: '#D1FAE5', color: '#065F46', borderRadius: 6, padding: '1px 6px' }}>{t('invoiceAlreadySent')}</span>
                              )}
                            </span>
                            <span style={{ fontSize: 11, fontWeight: 500, color: '#9A9690', marginTop: 1 }}>{subtitle}</span>
                          </span>
                          <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.02em', fontSize: 13, flexShrink: 0, color: 'var(--m-ink)', marginLeft: 16 }}>{formatMoney(Number(inv.value_huf || 0), userCurrency)}</b>
                        </button>
                      </article>
                    );
                  })}</div>}
                  {filteredInvoices.length > invShowCount && (
                    <button onClick={() => setInvShowCount(n => n + 10)} style={{ width: '100%', height: 40, border: 0, borderRadius: 20, background: 'rgba(38,50,72,0.07)', color: PROJ_BG, fontSize: 13, fontWeight: 700, cursor: 'pointer', marginTop: 4 }}>
                      {t('showMoreInvoices', { count: filteredInvoices.length - invShowCount })}
                    </button>
                  )}
                </>
              );
            })()}
          </div>

          {!isClosed && (
            <button onClick={() => { if (guardReadOnly()) return; setInvoiceItems([]); setInvoiceSheetMode("project"); setInvoiceSheet(true); }} style={{ width: '100%', height: 48, border: 0, borderRadius: 24, background: '#C2C9D6', color: PROJ_BG, fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
              {t('addInvoice')}
            </button>
          )}
          </SectionPod>

          {/* ── Diary ── */}
          <SectionPod
            isOpen={openSectionPods.diary}
            onToggle={() => toggleSectionPod('diary')}
            title={t('sectionDiary')}
            summary={diaryEntries.filter(e => !e.deleted_at).length > 0 ? String(diaryEntries.filter(e => !e.deleted_at).length) : null}
          >

          {/* Diary entries */}
          <div style={{ background: '#fff', borderRadius: 20, boxShadow: CARD_SHADOW, overflow: 'hidden', color: 'var(--m-ink)', padding: diaryEntries.filter(e => !e.deleted_at).length === 0 ? '0 16px' : '8px 16px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {diaryEntries.filter(e => !e.deleted_at).length === 0 ? (
              <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68', display: 'block', textAlign: 'center', padding: '16px 0' }}>{tDiary('noEntries')}</span>
            ) : (
            <>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#8A8F97', display: 'flex', pointerEvents: 'none' }} aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 11a7 7 0 1014 0 7 7 0 10-14 0M20 20l-4-4"/></svg>
                </span>
                <input maxLength={LIMIT.search}
                  type="search"
                  value={diarySearch}
                  onChange={e => setDiarySearch(e.target.value)}
                  placeholder={tDiary('diarySearch')}
                  style={{ width: '100%', boxSizing: 'border-box', height: 44, border: 'none', borderRadius: 22, background: '#fff', paddingLeft: 36, paddingRight: 12, fontSize: 14, fontWeight: 500, color: 'var(--m-ink)', outline: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
                />
              </div>
              {filteredDiary.length === 0
                ? <span style={{ fontSize: 13, fontWeight: 600, color: '#8A8F97', display: 'block', textAlign: 'center', padding: '16px 0' }}>{tDiary('noEntries')}</span>
                : filteredDiary.slice(0, diaryShowCount).map((entry, idx) => {
              const photos = (entry.photos || []).filter(p => !p.is_private);
              const subtitle = [entry.work_type, entry.entry_date ? formatDate(entry.entry_date) : null].filter(Boolean).join(' · ');
              return (
                <article key={entry.id}>
                  <button
                    type="button"
                    onClick={() => openDiaryDetail(entry)}
                    style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px', border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer', borderRadius: 12 }}
                  >
                    <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 12, background: '#F1F1F3', color: '#5A5F68', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}>
                      {idx + 1}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
                      <b style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--m-ink)' }}>{entry.title || entry.work_type || '—'}</b>
                      <span style={{ fontSize: 11, fontWeight: 500, color: '#9A9690', marginTop: 1 }}>{subtitle}</span>
                    </span>
                    <span style={{ height: 20, padding: '0 8px', borderRadius: 10, fontSize: 10, fontWeight: 700, background: entry.is_public ? '#E7F4EC' : '#E3E7EE', color: entry.is_public ? '#14532D' : PROJ_BG, flexShrink: 0 }}>
                      {entry.is_public ? tDiary('publicBadge') : tDiary('privateBadge')}
                    </span>
                  </button>
                </article>
              );
            })}
            {filteredDiary.length > diaryShowCount && (
              <button onClick={() => setDiaryShowCount(n => n + 10)} style={{ width: '100%', height: 40, border: 0, borderRadius: 20, background: 'rgba(38,50,72,0.07)', color: PROJ_BG, fontSize: 13, fontWeight: 700, cursor: 'pointer', marginTop: 4 }}>
                {t('showMoreInvoices', { count: filteredDiary.length - diaryShowCount })}
              </button>
            )}
            </>)}
          </div>

          {!isClosed && (
            <button onClick={() => { if (guardReadOnly()) return; setDiarySheet(true); }} style={{ width: '100%', height: 48, border: 0, borderRadius: 24, background: '#C2C9D6', color: PROJ_BG, fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
              {tDiary('addEntry')}
            </button>
          )}
          </SectionPod>

          {/* ── Payments ── */}
          <SectionPod
            isOpen={openSectionPods.payments}
            onToggle={() => toggleSectionPod('payments')}
            title={t('sectionPayments')}
            summary={paymentPlan.length > 0 ? String(paymentPlan.length) : null}
          >

          {/* Client invoices list */}
          <div style={{ background: '#fff', borderRadius: 20, boxShadow: CARD_SHADOW, padding: filteredClientInvoices.length === 0 ? '0 16px' : '8px 16px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredClientInvoices.length === 0 ? (
              <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68', display: 'block', textAlign: 'center', padding: '16px 0' }}>{t('noInvoices')}</span>
            ) : filteredClientInvoices.map((inv, idx) => {
              const cc = CAT_COLORS[inv.category] || CAT_COLORS.other;
              return (
                <button key={inv.id} type="button" onClick={() => openInvoiceDetail(inv)}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer', borderTop: idx > 0 ? '1px solid #F0EEE8' : 'none' }}>
                  <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 12, background: cc.bg, color: cc.fg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M7 3h7l4 4v14H7zM14 3v5h4"/></svg>
                  </span>
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
                    <b style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--m-ink)' }}>{inv.description || inv.invoice_number || '—'}</b>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 1 }}>
                      <span style={{ fontSize: 11, fontWeight: 500, color: '#9A9690' }}>
                        {inv.fizetesi_datum ? formatDate(inv.fizetesi_datum) : formatDate(inv.created_at)}
                      </span>
                      {inv.invoice_status === 'paid' ? (
                        <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, background: '#D1FAE5', color: '#065F46', borderRadius: 6, padding: '1px 6px' }}>{t('invoiceStatusPaid')}</span>
                      ) : inv.sent_to_client_at ? (
                        <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, background: '#E0F2FE', color: '#0369A1', borderRadius: 6, padding: '1px 6px' }}>{t('invoiceAlreadySent')}</span>
                      ) : inv.is_approved === false ? (
                        <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, background: '#FEF3C7', color: '#92400E', borderRadius: 6, padding: '1px 6px' }}>{t('pendingApprovalBadge')}</span>
                      ) : (isOwner || isKollektivOwner) ? (
                        <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, background: '#F1F5F9', color: '#5A6070', borderRadius: 6, padding: '1px 6px' }}>{t('approveInvoiceBtn')}</span>
                      ) : null}
                    </span>
                  </span>
                  <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.02em', fontSize: 13, flexShrink: 0, color: 'var(--m-ink)' }}>{formatMoney(Number(inv.value_huf || 0), userCurrency)}</b>
                </button>
              );
            })}
          </div>

          {!isClosed && (
            <button onClick={() => { if (guardReadOnly()) return; setInvoiceItems([]); setInvoiceSheetMode("client"); setInvoiceSheet(true); }} style={{ width: '100%', height: 48, border: 0, borderRadius: 24, background: '#C2C9D6', color: PROJ_BG, fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
              {t('addInvoice')}
            </button>
          )}
          </SectionPod>

        </div>
      </div>

      {/* Add Invoice FAB */}
      {!isClosed && (
        <button
          onClick={() => { if (guardReadOnly()) return; setInvoiceItems([]); setInvoiceSheetMode("project"); setInvoiceSheet(true); }}
          aria-label={t('addInvoice')}
          style={{
            position: 'fixed', zIndex: 25,
            bottom: `calc(22px + env(safe-area-inset-bottom))`,
            left: '50%',
            transform: `translateX(-50%) translateY(${openSectionPods.expenses ? '160%' : '0'})`,
            opacity: openSectionPods.expenses ? 0 : 1,
            height: 56, padding: '0 28px',
            border: 0, borderRadius: 28,
            background: PROJ_BG, color: '#fff',
            fontSize: 15, fontWeight: 700,
            display: 'flex', alignItems: 'center', gap: 10,
            cursor: 'pointer',
            boxShadow: '0 8px 24px -6px rgba(11,15,23,0.55)',
            transition: 'transform 0.25s cubic-bezier(0.4,0,0.2,1)',
            pointerEvents: openSectionPods.expenses ? 'none' : 'auto',
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          {t('addInvoice')}
        </button>
      )}

      {/* Hidden file inputs for invoice sheet */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={e => { const files = Array.from(e.target.files); e.target.value = ''; if (files.length) handleInvoiceFiles(files); }} />
      <input ref={galleryRef} type="file" accept="image/*,application/pdf" multiple style={{ display: 'none' }} onChange={e => { const files = Array.from(e.target.files); e.target.value = ''; if (files.length) handleInvoiceFiles(files); }} />

      {/* Room items sheet */}
      {openSectionSheet && (() => {
        const room = openSectionSheet;
        const isGeneral    = room.id === 'general';
        const roomInvoices = projCostInvoices.filter(inv => isGeneral ? !inv.room_id : inv.room_id === room.id);
        const roomLabour   = projLabour.filter(le  => isGeneral ? !le.room_id  : le.room_id  === room.id);
        const CAT_LABEL_LOCAL = { material: tProj2('catMaterial'), labour: tProj2('catLabour'), equipment: tProj2('catTools'), delivery: tProj2('catDelivery'), parking: tProj2('catParking'), other: tProj2('catOther') };
        const canEditSection = !isGeneral && (showOwnerActions || room.created_by === currentUser?.id);
        return (
          <Sheet onClose={() => setOpenSectionSheet(null)} ariaLabel={room.name} maxHeight="88svh">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 32, height: 32, borderRadius: 10, background: '#F1F1F3', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#5A5F68', flexShrink: 0 }}>
                {isGeneral ? 0 : rooms.indexOf(room) + 1}
              </span>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: 'var(--m-ink)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {room.name}
              </span>
              {canEditSection && (
                <button type="button"
                  onClick={() => { setOpenSectionSheet(null); setEditingSection(room); setSectionModalOpen(true); }}
                  style={{ flexShrink: 0, width: 44, height: 44, border: 0, borderRadius: 22, background: '#F1F1F3', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  aria-label={t('editProject')}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"/></svg>
                </button>
              )}
              {canEditSection && (
                <button type="button"
                  onClick={() => { setOpenSectionSheet(null); setConfirmDeleteSection(room); }}
                  style={{ flexShrink: 0, width: 44, height: 44, border: 0, borderRadius: 22, background: '#FDECEC', color: '#9B1C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  aria-label={t('deleteLabel')}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>
                </button>
              )}
            </div>
            {room.description && (
              <span style={{ fontSize: 14, fontWeight: 500, color: '#5A5F68', lineHeight: 1.5 }}>{room.description}</span>
            )}
            {roomInvoices.length === 0 && roomLabour.length === 0 && (
              <span style={{ fontSize: 14, color: '#8A8F97', display: 'block', textAlign: 'center', padding: '16px 0' }}>{t('noInvoices')}</span>
            )}
            {roomInvoices.map(inv => {
              const cc = CAT_COLORS[inv.category] || CAT_COLORS.other;
              return (
                <button key={inv.id} type="button" onClick={() => { setOpenSectionSheet(null); openInvoiceDetail(inv); }}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', border: 0, borderRadius: 16, background: '#fff', textAlign: 'left', cursor: 'pointer', boxShadow: '0 1px 0 rgba(14,17,22,.04),0 8px 18px -14px rgba(14,17,22,.35)' }}>
                  <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 12, background: cc.bg, color: cc.fg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M7 3h7l4 4v14H7zM14 3v5h4"/></svg>
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inv.description || '—'}</span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#9A9690' }}>{CAT_LABEL_LOCAL[inv.category] || inv.category}</span>
                  </span>
                  <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 15, color: 'var(--m-ink)', flexShrink: 0 }}>{formatMoney(Number(inv.value_huf || 0), userCurrency)}</span>
                </button>
              );
            })}
            {roomLabour.map(le => (
              <div key={le.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 16, background: '#fff', boxShadow: '0 1px 0 rgba(14,17,22,.04),0 8px 18px -14px rgba(14,17,22,.35)' }}>
                <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 12, background: CAT_COLORS.labour.bg, color: CAT_COLORS.labour.fg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{le.description || le.work_type || '—'}</span>
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#9A9690' }}>{tProj2('catLabour')}</span>
                </span>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 15, color: 'var(--m-ink)', flexShrink: 0 }}>{formatMoney(Number(le.value_huf || 0), userCurrency)}</span>
              </div>
            ))}
          </Sheet>
        );
      })()}

      {/* Section delete confirm sheet */}
      {confirmDeleteSection && (() => {
        const sec = confirmDeleteSection;
        const secInvoices = projCostInvoices.filter(inv => inv.room_id === sec.id);
        const secLabour   = projLabour.filter(le  => le.room_id  === sec.id);
        const costCount   = secInvoices.length + secLabour.length;
        const hasCosts    = costCount > 0;
        return (
          <Sheet
            onClose={() => setConfirmDeleteSection(null)}
            ariaLabel={t('sectionDeleteTitle')}
            footer={
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" onClick={() => setConfirmDeleteSection(null)}
                  style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
                <button type="button" onClick={() => { setConfirmDeleteSection(null); handleDeleteSection(sec); }}
                  style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#B71C1C', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
                  {t('sectionDeleteBtn')}
                </button>
              </div>
            }
          >
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116', lineHeight: 1.1, marginTop: 25 }}>
              {t('sectionDeleteTitle')}
            </span>
            <span style={{ fontSize: 15, fontWeight: 500, color: '#4A4F57', lineHeight: 1.5 }}>
              {hasCosts ? t('sectionDeleteWithCostsMsg', { count: costCount }) : t('sectionDeleteMsg')}
            </span>
            {hasCosts && (
              <div style={{ padding: '10px 14px', borderRadius: 16, background: '#FFF1E0', color: '#6B3300', fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>
                „{sec.name}" · {costCount} {costCount === 1 ? 'tétel' : 'tétel'}
              </div>
            )}
          </Sheet>
        );
      })()}

      {/* Invoice sheet */}
      {invoiceSheet && (
        <Sheet onClose={closeInvoiceSheet} ariaLabel={t('addInvoice')} maxHeight="94svh">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('addInvoice')}</span>
              <CloseBtnDark onClick={closeInvoiceSheet} />
            </div>

            {/* OCR info card */}
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', borderRadius: 12, background: hasPremium ? 'rgba(16,185,129,0.08)' : 'rgba(100,116,139,0.08)', border: `1px solid ${hasPremium ? 'rgba(16,185,129,0.25)' : 'rgba(100,116,139,0.2)'}` }}>
              <span style={{ flexShrink: 0, marginTop: 2, color: hasPremium ? '#059669' : '#64748b' }}>
                {hasPremium
                  ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                  : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                }
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: hasPremium ? '#059669' : '#334155', marginBottom: 2 }}>
                  {hasPremium ? tProj2('ocrPremiumTitle') : tProj2('ocrBasicTitle')}
                </div>
                <div style={{ fontSize: 12, color: hasPremium ? '#064e3b' : '#64748b', lineHeight: 1.5 }}>
                  {hasPremium ? tProj2('ocrPremiumSub') : tProj2('ocrBasicSub')}
                </div>
                {!hasPremium && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                    <button onClick={() => router.push(p('/elofizetes'))} style={{ height: 32, padding: '0 14px', border: 'none', borderRadius: 16, background: PROJ_BG, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                      {tProj2('ocrUpgradeBtn')} →
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Upload buttons — hidden once items exist */}
            {invoicePages.length > 0 && (pagesBusy
              ? <div role="status" style={{ padding: '24px 0', textAlign: 'center', fontSize: 15, fontWeight: 700 }}>{tProj2('processingOcr')}</div>
              : <InvoicePagesTray
                  files={invoicePages}
                  onAdd={handleInvoiceFiles}
                  onRemove={(i) => setInvoicePages(prev => prev.filter((_, n) => n !== i))}
                  onAnalyze={analyzePages}
                  useAi={hasPremium}
                  separate={pagesSeparate}
                  onSeparate={setPagesSeparate}
                />
            )}
            {invoiceItems.length === 0 && invoicePages.length === 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {invoiceSheetMode === 'project' && (
                  <button onClick={() => cameraRef.current?.click()} style={{ width: '100%', height: 56, border: 0, borderRadius: 24, background: PROJ_BG, color: '#fff', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2zM12 17a4 4 0 100-8 4 4 0 000 8z"/></svg>
                    {tProj2('uploadCamera')}
                  </button>
                )}
                <button onClick={() => galleryRef.current?.click()} style={{ width: '100%', height: 56, border: 0, borderRadius: 24, background: invoiceSheetMode === 'client' ? PROJ_BG : '#E3E7EE', color: invoiceSheetMode === 'client' ? '#fff' : PROJ_BG, fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 9h6M9 15h6M9 12h6"/></svg>
                  {tProj2('uploadFile')}
                </button>
                {invoiceSheetMode === 'project' && (
                  <button onClick={() => setInvoiceItems(prev => [...prev, newInvoiceItem()])} style={{ width: '100%', height: 56, border: 0, borderRadius: 24, background: 'rgba(38,50,72,0.08)', color: 'var(--m-ink)', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    {tProj2('manualEntry')}
                  </button>
                )}
              </div>
            )}

            {/* Invoice items */}
            {invoiceItems.map((item, idx) => (
              <div key={item.localId} style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: idx > 0 ? 16 : 0, borderTop: idx > 0 ? '1px solid #E5E3DC' : 'none' }}>

                {item.status === 'processing' || item.status === 'pending' ? (
                  <div style={{ height: 52, display: 'flex', alignItems: 'center', gap: 10, color: '#5A5F68' }}>
                    <div style={{ width: 20, height: 20, border: `2.5px solid ${PROJ_BG}`, borderTopColor: 'transparent', borderRadius: 10, animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{tProj2('processingOcr')}</span>
                  </div>
                ) : (
                  <>
                    {/* Image + remove row */}
                    {item.previewUrl && (
                      <div style={{ position: 'relative' }}>
                        {item.file?.type === 'application/pdf' ? (
                          <button type="button" onClick={() => window.open(item.previewUrl, '_blank')}
                            style={{ width: '100%', height: 72, border: 'none', borderRadius: 14, background: '#FEE2E2', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', cursor: 'pointer', textAlign: 'left' }}>
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#B91C1C" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="12" y2="17"/></svg>
                            <span style={{ fontSize: 13, fontWeight: 700, color: '#B91C1C' }}>{item.file?.name || 'document.pdf'}</span>
                          </button>
                        ) : (
                          <button type="button" onClick={() => setLightboxPreview(item.previewUrl)}
                            style={{ width: '100%', height: 100, border: 'none', borderRadius: 14, overflow: 'hidden', background: '#F0EEE8', cursor: 'zoom-in', padding: 0 }}>
                            <img src={item.previewUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          </button>
                        )}
                        <button onClick={() => removeInvoiceItem(item.localId)} style={{ position: 'absolute', top: 8, right: 8, width: 30, height: 30, border: 0, borderRadius: 15, background: 'rgba(0,0,0,0.45)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
                        </button>
                      </div>
                    )}

                    {item.foreignCurrency && (
                      <div style={{ padding: '8px 12px', borderRadius: 10, background: '#FFF1E0', color: '#8A4200', fontSize: 13, fontWeight: 600 }}>⚠ {tProj2('invoiceForeignCurrencyWarning')}</div>
                    )}

                    {(() => {
                      const isManual = !item.file;
                      const FLD = { height: 52, border: 0, borderRadius: 16, background: '#fff', padding: '0 14px', fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', outline: 'none', width: '100%', boxSizing: 'border-box', fontFamily: 'inherit' };
                      const ALL_UNITS = ['m²', 'm', 'fm', 'db', 'kg', 'l', 'zsák', 'csomag', 'm³', 'nap', 'h'];
                      const computedTotal = isManual ? Math.round((Number(item.qty) || 0) * (parseFloat(item.unitPrice) || 0)) : null;
                      return (
                        <>
                          {/* Category chips — colour-coded per type */}
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {CAT_OPTIONS.map(c => {
                              const on  = item.category === c.id;
                              const cc  = CAT_COLORS[c.id] || CAT_COLORS.other;
                              return (
                                <button key={c.id} onClick={() => updateInvoiceItem(item.localId, { category: c.id })} aria-pressed={on}
                                  style={{ height: 36, padding: '0 14px', border: 'none', borderRadius: 18, fontSize: 13, fontWeight: 700, background: on ? cc.fg : '#fff', color: on ? '#fff' : '#5A5F68', cursor: 'pointer', boxShadow: on ? 'none' : '0 1px 3px rgba(0,0,0,0.08)' }}>
                                  {c.label}
                                </button>
                              );
                            })}
                          </div>

                          {/* Description */}
                          <input maxLength={LIMIT.line} type="text" placeholder={item.descriptionSuggestion || tProj2('invoiceDescription')} value={item.description} onChange={e => updateInvoiceItem(item.localId, { description: e.target.value })}
                            style={FLD} />

                          {isManual ? (
                            <>
                              {/* Qty stepper + unit chips */}
                              <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: 10, alignItems: 'start' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                                  <button type="button" onClick={() => updateInvoiceItem(item.localId, { qty: (Number(item.qty) || 0) + 1 })}
                                    style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: PROJ_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                                  </button>
                                  <input type="text" inputMode="decimal" value={item.qty}
                                    onChange={e => { const v = parseFloat(e.target.value.replace(/,/g, '.')); updateInvoiceItem(item.localId, { qty: isNaN(v) ? 0 : v }); }}
                                    style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, width: 72, textAlign: 'center', border: 0, background: 'transparent', outline: 'none', color: '#0E1116', padding: '8px 0' }} />
                                  <button type="button" onClick={() => updateInvoiceItem(item.localId, { qty: Math.max(0, (Number(item.qty) || 0) - 1) })}
                                    style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#F1F1F3', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>
                                  </button>
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                  {ALL_UNITS.map(u => (
                                    <button key={u} type="button" onClick={() => updateInvoiceItem(item.localId, { unit: u })}
                                      style={{ height: 40, padding: '0 14px', border: 'none', borderRadius: 20, background: item.unit === u ? PROJ_BG : '#fff', color: item.unit === u ? '#fff' : '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer', boxShadow: item.unit === u ? 'none' : '0 1px 3px rgba(0,0,0,0.08)' }}>
                                      {u}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Unit price + auto-calculated total */}
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  <span style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{tProj2('unitPrice')}</span>
                                  <div style={{ position: 'relative' }}>
                                    <input type="number" inputMode="numeric" min="0" placeholder="0" value={item.unitPrice} onChange={e => updateInvoiceItem(item.localId, { unitPrice: e.target.value })}
                                      style={{ ...FLD, paddingRight: 42 }} />
                                    <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>{userCurrency || 'HUF'}</span>
                                  </div>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  <span style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{tProj2('totalAmount')}</span>
                                  <div style={{ position: 'relative', height: 52, borderRadius: 16, background: computedTotal > 0 ? '#E3E7EE' : '#F7F5EF', display: 'flex', alignItems: 'center', paddingLeft: 14, paddingRight: 42, boxSizing: 'border-box' }}>
                                    <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: computedTotal > 0 ? PROJ_BG : '#B0ADA6', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {computedTotal > 0 ? computedTotal.toLocaleString('hu-HU') : '0'}
                                    </span>
                                    <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: computedTotal > 0 ? PROJ_BG : '#B0ADA6', pointerEvents: 'none' }}>{userCurrency || 'HUF'}</span>
                                  </div>
                                </div>
                              </div>
                            </>
                          ) : (
                            /* Photo item — simple total amount field */
                            <AmountInput value={item.valueHuf} onChange={valueHuf => updateInvoiceItem(item.localId, { valueHuf })} currency={userCurrency} style={{ ...FLD, fontSize: 28, fontWeight: 700 }} />
                          )}

                          {/* Section */}
                          {rooms.length > 0 && (
                            <select value={item.roomId} onChange={e => updateInvoiceItem(item.localId, { roomId: e.target.value })}
                              style={{ ...FLD, color: item.roomId ? 'var(--m-ink)' : '#8A8F97', cursor: 'pointer', appearance: 'none', WebkitAppearance: 'none' }}>
                              <option value="">{t('sectionGeneral')}</option>
                              {rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                            </select>
                          )}

                          {/* Invoice metadata */}
                          <div style={{ borderTop: '1px solid #E5E3DC', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <input maxLength={LIMIT.code} type="text" placeholder={t('invoiceNumberPh')} value={item.invoiceNumber} onChange={e => updateInvoiceItem(item.localId, { invoiceNumber: e.target.value })}
                              style={{ ...FLD, fontSize: 14 }} />
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#5A5F68', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('kelteDatumField')}</span>
                                <input type="date" value={item.kelteDatum} onChange={e => updateInvoiceItem(item.localId, { kelteDatum: e.target.value })} style={{ ...FLD, fontSize: 14, color: item.kelteDatum ? 'var(--m-ink)' : '#8A8F97' }} />
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#5A5F68', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('fizetesiDatumField')}</span>
                                <input type="date" value={item.fizetesiDatum} onChange={e => updateInvoiceItem(item.localId, { fizetesiDatum: e.target.value })} style={{ ...FLD, fontSize: 14, color: item.fizetesiDatum ? 'var(--m-ink)' : '#8A8F97' }} />
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {[
                                { id: 'eloleg', label: t('paymentTypeEloleg') },
                                { id: 'vegszamla', label: t('paymentTypeVegszamla') },
                                { id: 'reszlet', label: t('paymentTypeReszlet') },
                                { id: 'other', label: t('paymentTypeOther') },
                              ].map(pt => {
                                const on = item.paymentType === pt.id;
                                return (
                                  <button key={pt.id} type="button" onClick={() => updateInvoiceItem(item.localId, { paymentType: on ? '' : pt.id })}
                                    style={{ height: 34, padding: '0 12px', border: 'none', borderRadius: 17, fontSize: 12, fontWeight: 700, background: on ? PROJ_BG : '#fff', color: on ? '#fff' : '#5A5F68', cursor: 'pointer', boxShadow: on ? 'none' : '0 1px 3px rgba(0,0,0,0.08)' }}>
                                    {pt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </>
                )}
              </div>
            ))}

            {/* Save */}
            {invoiceItems.length > 0 && invoicePages.length === 0 && (() => {
              const canSave = !savingInvoices
                && invoiceItems.every(i => {
                  if (i.status === 'processing' || i.status === 'pending') return false;
                  if (!i.file) return Number(i.qty) > 0 && Number(i.unitPrice) > 0;
                  return Number(i.valueHuf) > 0;
                });
              return (
                <button onClick={handleInvoiceSubmit} disabled={!canSave}
                  style={{ height: 60, border: 0, borderRadius: 30, background: canSave ? PROJ_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSave ? 'pointer' : 'default' }}>
                  {savingInvoices ? '…' : tProj2('saveAll')}
                </button>
              );
            })()}
        </Sheet>
      )}

      {/* Invoice detail sheet */}
      {invDetailSheet && (() => {
        const inv = invDetailSheet;
        const CAT_LABEL_KEY = { material: 'catMaterial', labour: 'catLabour', equipment: 'catTools', delivery: 'catDelivery', parking: 'catParking', other: 'catOther' };
        const canEdit = !isClosed && ((isOwner || isKollektivOwner) || inv.uploaded_by === currentUser?.id);
        return (
          <Sheet onClose={() => setInvDetailSheet(null)} ariaLabel={t('invoiceDetailTitle')} maxHeight="94svh" title={t('invoiceDetailTitle')}>
            {/* Header card: title + amount */}
            <div style={{ background: '#F7F5EF', borderRadius: 18, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#8A8F97' }}>{tProj(CAT_LABEL_KEY[inv.category] || 'catOther')}</span>
                {(inv.date || (project?.collective_id && inv.uploader_name)) && (
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#8A8F97' }}>
                    {[inv.date ? formatDate(inv.date) : null, project?.collective_id && inv.uploader_name ? inv.uploader_name : null].filter(Boolean).join(' · ')}
                  </span>
                )}
              </div>
              {canEdit ? (
                <input maxLength={LIMIT.line} type="text" value={invDetailDesc} onChange={e => setInvDetailDesc(e.target.value)} placeholder={t('invoiceDescPh')}
                  style={{ width: '100%', boxSizing: 'border-box', height: 44, border: 'none', borderRadius: 12, background: '#fff', padding: '0 14px', fontSize: 15, fontWeight: 600, color: 'var(--m-ink)', outline: 'none', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }} />
              ) : inv.description ? (
                <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--m-ink)', lineHeight: 1.3 }}>{inv.description}</span>
              ) : null}
              {canEdit ? (
                <div style={{ position: 'relative' }}>
                  <input type="number" inputMode="numeric" min="1" value={invDetailValueHuf} onChange={e => setInvDetailValueHuf(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', height: 52, border: 'none', borderRadius: 12, background: '#fff', paddingLeft: 14, paddingRight: 56, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 28, fontWeight: 700, color: 'var(--m-ink)', outline: 'none', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }} />
                  <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: '#8A8F97', fontSize: 14, pointerEvents: 'none' }}>{userCurrency || 'HUF'}</span>
                </div>
              ) : (
                <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.02em', fontSize: 32, color: 'var(--m-ink)' }}>{formatMoney(Number(inv.value_huf || 0), userCurrency)}</b>
              )}
            </div>

            {/* Paid / Unpaid toggle switch — approved invoices, owner or own member invoice */}
            {inv.is_approved !== false && ((isOwner || isKollektivOwner) || (isMember && inv.uploaded_by === currentUser?.id)) && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--m-ink)' }}>
                  {inv.invoice_status === 'paid' ? t('invoiceStatusPaid') : t('invoiceStatusUnpaid')}
                </span>
                <button
                  onClick={() => handleToggleInvStatus(inv)}
                  disabled={togglingInvStatusId === inv.id}
                  aria-pressed={inv.invoice_status === 'paid'}
                  style={{ position: 'relative', width: 52, height: 30, borderRadius: 15, border: 0, background: inv.invoice_status === 'paid' ? '#059669' : '#D1D5DB', cursor: 'pointer', flexShrink: 0, transition: 'background 0.2s', padding: 0 }}>
                  <span style={{ position: 'absolute', top: 3, left: inv.invoice_status === 'paid' ? 25 : 3, width: 24, height: 24, borderRadius: 12, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.25)', transition: 'left 0.2s', display: 'block' }} />
                </button>
              </div>
            )}

            {/* Image or PDF */}
            {inv.image_url && (() => {
              const isPdf = /\.pdf(\?|$)/i.test(inv.image_url) || /\.pdf$/i.test(inv.storage_path || '');
              const fileName = inv.storage_path?.split('/').pop() || 'document.pdf';
              return (
                <div style={{ position: 'relative', borderRadius: 20, overflow: 'hidden' }}>
                  {isPdf ? (
                    <button type="button" onClick={() => window.open(invoiceFileSrc(inv.image_url, inv.id), '_blank')}
                      style={{ width: '100%', boxSizing: 'border-box', height: 88, border: 0, borderRadius: 20, background: '#F7F5EF', display: 'flex', alignItems: 'center', gap: 14, padding: '0 16px', cursor: 'pointer', textAlign: 'left' }}>
                      <span style={{ flexShrink: 0, width: 48, height: 48, borderRadius: 14, background: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="12" y2="17"/></svg>
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <b style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fileName}</b>
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#8A8F97' }}>PDF · {t('tapToOpen')}</span>
                      </span>
                    </button>
                  ) : (
                    <img src={invoiceFileSrc(inv.image_url, inv.id)} alt={inv.description || ''} onClick={() => setLightboxInv(inv)} style={{ width: '100%', maxHeight: 220, objectFit: 'cover', display: 'block', cursor: 'pointer' }} />
                  )}
                  {canEdit && (
                    <button onClick={handleDeleteInvImage} disabled={deletingInvImage} aria-label={t('invoiceDeleteImage')}
                      style={{ position: 'absolute', top: 10, right: 10, width: 40, height: 40, border: 0, borderRadius: 20, background: 'rgba(183,28,28,0.85)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', opacity: deletingInvImage ? 0.6 : 1 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Description */}
            {/* Category chips */}
            {canEdit && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {CAT_OPTIONS.map(c => {
                  const on = invDetailCat === c.id;
                  return (
                    <button key={c.id} onClick={() => setInvDetailCat(c.id)} aria-pressed={on}
                      style={{ height: 36, padding: '0 14px', border: 0, borderRadius: 18, background: on ? c.fg : '#fff', color: on ? '#fff' : 'var(--m-ink)', fontSize: 13, fontWeight: 700, cursor: 'pointer', boxShadow: on ? 'none' : '0 1px 0 rgba(14,17,22,0.06), 0 8px 16px -10px rgba(14,17,22,0.3)' }}>
                      {c.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Section */}
            {canEdit && rooms.length > 0 && (
              <select value={invDetailRoomId} onChange={e => setInvDetailRoomId(e.target.value)}
                style={{ width: '100%', height: 48, border: 'none', borderRadius: 14, background: '#fff', padding: '0 14px', fontSize: 15, fontWeight: 500, color: invDetailRoomId ? 'var(--m-ink)' : '#8A8F97', cursor: 'pointer', outline: 'none', boxShadow: 'none', appearance: 'none', WebkitAppearance: 'none' }}>
                <option value="">{t('sectionGeneral')}</option>
                {rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            )}

            {/* Invoice metadata display */}
            {(inv.invoice_number || inv.fizetesi_datum || inv.payment_type) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, background: '#F7F5EF', borderRadius: 14, padding: '10px 14px' }}>
                {inv.invoice_number && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink)' }}>{t('invoiceNumberField')}: <b>{inv.invoice_number}</b></span>}
                {inv.fizetesi_datum && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink)' }}>{t('fizetesiDatumField')}: <b>{new Date(inv.fizetesi_datum).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' })}</b></span>}
                {inv.payment_type && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink)' }}>{t(`paymentType${inv.payment_type.charAt(0).toUpperCase() + inv.payment_type.slice(1)}`) || inv.payment_type}</span>}
              </div>
            )}

            {/* Member hint + delete for own pending invoice */}
            {isMember && inv.is_approved === false && inv.uploaded_by === currentUser?.id && (
              <>
                <div style={{ padding: '10px 14px', borderRadius: 12, background: '#FEF3C7', color: '#92400E', fontSize: 13, fontWeight: 600 }}>
                  {t('memberInvoiceHint')}
                </div>
                <button onClick={() => { setInvDetailSheet(null); handleDeleteInvoice(inv.id); }} aria-label={t('deleteInvoice')}
                  style={{ width: '100%', height: 52, border: 0, borderRadius: 26, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', fontSize: 14, fontWeight: 700 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
                  {t('deleteInvoice')}
                </button>
              </>
            )}

            {/* Owner: approve + delete for unapproved member invoices */}
            {(isOwner || isKollektivOwner) && inv.is_approved === false && (
              <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={() => { setInvDetailSheet(null); handleDeleteInvoice(inv.id); }} aria-label={t('deleteInvoice')}
                  style={{ flex: 2, height: 52, border: 0, borderRadius: 26, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
                </button>
                <button onClick={() => handleApproveInvoice(inv.id)} disabled={approvingInvoiceId === inv.id}
                  style={{ flex: 10, height: 52, border: 0, borderRadius: 26, background: approvingInvoiceId === inv.id ? '#B9B5AA' : '#059669', color: '#fff', fontSize: 15, fontWeight: 700, cursor: approvingInvoiceId === inv.id ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  {approvingInvoiceId === inv.id ? '…' : t('approveInvoiceBtn')}
                </button>
              </div>
            )}

            {/* Bottom actions — hidden when pending approval */}
            {canEdit && inv.is_approved !== false && (
              <div style={{ display: 'flex', gap: 8, marginTop: 30 }}>
                <button onClick={() => { setInvDetailSheet(null); handleDeleteInvoice(inv.id); }} aria-label={t('deleteInvoice')}
                  style={{ flex: 2, height: 56, border: 0, borderRadius: 28, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
                </button>
                <button onClick={handleSaveInvDetail} disabled={savingInvDetail}
                  style={{ flex: 8, height: 56, border: 0, borderRadius: 28, background: savingInvDetail ? '#B9B5AA' : PROJ_BG, color: '#fff', fontSize: 15, fontWeight: 700, cursor: savingInvDetail ? 'default' : 'pointer' }}>
                  {savingInvDetail ? '…' : t('costTargetSave')}
                </button>
                {(isOwner || isKollektivOwner) && !isClosed && (
                  <button onClick={() => { setSendInvoiceSheet(inv); setSendCustomMsg(''); setSendToEmail(client?.email || ''); setPreviewHtml(null); setInvDetailSheet(null); }}
                    style={{ flex: 2, height: 56, border: 0, borderRadius: 28, background: inv.sent_to_client_at ? '#E3E7EE' : '#263248', color: inv.sent_to_client_at ? PROJ_BG : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>
                  </button>
                )}
              </div>
            )}
          </Sheet>
        );
      })()}

      {/* Diary detail sheet */}
      {diaryDetailSheet && (() => {
        const entry = diaryDetailSheet;
        const photos = (entry.photos || []).filter(p => !p.is_private);
        const canEdit = !isClosed && ((isOwner || isKollektivOwner) || entry.created_by === currentUser?.id);
        const inp = { width: '100%', boxSizing: 'border-box', border: 0, borderRadius: 18, background: '#fff', padding: '0 14px', fontSize: 15, fontWeight: 500, color: 'var(--m-ink)', outline: 0, boxShadow: '0 1px 0 rgba(14,17,22,0.06), 0 8px 16px -10px rgba(14,17,22,0.3)' };
        return (
          <Sheet onClose={() => setDiaryDetailSheet(null)} ariaLabel={entry.title || tDiary('pageTitle')} maxHeight="94svh">

            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#8A8F97', display: 'block', marginBottom: 2 }}>
                  {[entry.work_type, entry.entry_date ? formatDate(entry.entry_date) : null].filter(Boolean).join(' · ')}
                </span>
                <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 24, color: 'var(--m-ink)', display: 'block', lineHeight: 1.15 }}>{entry.title || '—'}</b>
              </div>
              <CloseBtnDark onClick={() => setDiaryDetailSheet(null)} />
            </div>

            {/* Photos */}
            {(photos.length > 0 || canEdit) && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {photos.map((photo, idx) => (
                  <div key={photo.id} style={{ position: 'relative', width: 80, height: 80, flexShrink: 0 }}>
                    <button type="button" onClick={() => setLightboxDiary({ photos, startIndex: idx })}
                      style={{ width: '100%', height: '100%', borderRadius: 14, overflow: 'hidden', border: 0, background: '#F4F2EC', padding: 0, cursor: 'pointer', display: 'block' }}>
                      <img src={photo.thumbnail_url || photo.drive_view_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </button>
                    {canEdit && (
                      <button type="button" onClick={async () => {
                        const res = await apiFetch(`/api/diary/photos/${photo.id}`, { method: 'DELETE' });
                        if (res.ok) setDiaryDetailSheet(prev => ({ ...prev, photos: (prev.photos || []).filter(p => p.id !== photo.id) }));
                      }} style={{ position: 'absolute', top: 2, right: 2, width: 22, height: 22, border: 0, borderRadius: 11, background: 'rgba(0,0,0,0.55)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
                      </button>
                    )}
                  </div>
                ))}
                {canEdit && (
                  <>
                    <button type="button" onClick={() => detailCameraRef.current?.click()} disabled={detailPhotoUploading}
                      style={{ width: 80, height: 80, borderRadius: 14, border: '1.5px dashed #B0ADA6', background: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', flexShrink: 0 }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8A8F97" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>
                      {detailPhotoUploading && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#8A8F97" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className="animate-spin"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4"/></svg>}
                    </button>
                    <input ref={detailCameraRef} type="file" accept="image/*,video/*" capture="environment" style={{ display: 'none' }} onChange={async e => {
                      const files = Array.from(e.target.files || []); e.target.value = '';
                      if (!files.length) return;
                      setDetailPhotoUploading(true);
                      try {
                        const uploaded = await uploadDiaryPhotos(entry.project_id, files);
                        await apiFetch(`/api/diary/${entry.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ add_photo_ids: uploaded.map(p => p.id) }) });
                        setDiaryDetailSheet(prev => ({ ...prev, photos: [...(prev.photos || []), ...uploaded] }));
                      } catch {} finally { setDetailPhotoUploading(false); }
                    }} />
                    <input ref={detailGalleryRef} type="file" accept="image/*,video/*" multiple style={{ display: 'none' }} onChange={async e => {
                      const files = Array.from(e.target.files || []); e.target.value = '';
                      if (!files.length) return;
                      setDetailPhotoUploading(true);
                      try {
                        const uploaded = await uploadDiaryPhotos(entry.project_id, files);
                        await apiFetch(`/api/diary/${entry.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ add_photo_ids: uploaded.map(p => p.id) }) });
                        setDiaryDetailSheet(prev => ({ ...prev, photos: [...(prev.photos || []), ...uploaded] }));
                      } catch {} finally { setDetailPhotoUploading(false); }
                    }} />
                  </>
                )}
              </div>
            )}

            {canEdit ? (
              <>
                {/* Title */}
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryTitle')}</span>
                  <input maxLength={LIMIT.name} type="text" value={diaryDetailTitle} onChange={e => setDiaryDetailTitle(e.target.value)} placeholder={tDiary('entryTitlePlaceholder')} style={{ ...inp, height: 52 }} />
                </label>

                {/* Work type */}
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryWorkType')}</span>
                  <input maxLength={LIMIT.name} type="text" value={diaryDetailWorkType} onChange={e => setDiaryDetailWorkType(e.target.value)} placeholder={tDiary('entryWorkTypePlaceholder')} style={{ ...inp, height: 52 }} />
                </label>

                {/* Body */}
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryText')}</span>
                  <textarea maxLength={LIMIT.long} value={diaryDetailBody} onChange={e => setDiaryDetailBody(e.target.value)} placeholder={tDiary('entryBodyPlaceholder')} rows={3}
                    style={{ ...inp, height: 88, padding: '14px', resize: 'none' }} />
                </label>

                {/* Public toggle — owner only, same position as create sheet */}
                {(isOwner || isKollektivOwner) && (
                <button type="button" onClick={() => setDiaryDetailIsPublic(v => !v)}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', boxSizing: 'border-box', padding: '14px 16px', border: 0, borderRadius: 20, background: diaryDetailIsPublic ? '#E8F4EC' : '#F7F5EF', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ flexShrink: 0, width: 36, height: 20, borderRadius: 10, background: diaryDetailIsPublic ? '#14532D' : '#B0ADA6', position: 'relative', transition: 'background 0.2s' }}>
                    <span style={{ position: 'absolute', top: 2, left: diaryDetailIsPublic ? 18 : 2, width: 16, height: 16, borderRadius: 8, background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
                    <b style={{ fontSize: 14, color: diaryDetailIsPublic ? '#14532D' : 'var(--m-ink)' }}>{diaryDetailIsPublic ? tDiary('entryPublicOn') : tDiary('entryPublicOff')}</b>
                    <span style={{ fontSize: 12, fontWeight: 500, color: '#5A5F68' }}>{tDiary('entryPublicHint')}</span>
                  </span>
                </button>
                )}

                {/* Internal note */}
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    {tDiary('entryInternalNote')}
                    <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', color: '#fff', background: '#dc2626', borderRadius: 4, padding: '1px 6px' }}>PRIVÁT</span>
                  </span>
                  <textarea maxLength={LIMIT.text} value={diaryDetailInternalNote} onChange={e => setDiaryDetailInternalNote(e.target.value)} placeholder={tDiary('entryInternalNotePlaceholder')} rows={2}
                    style={{ ...inp, height: 72, padding: '14px', resize: 'none' }} />
                </label>
              </>
            ) : (
              <>
                {entry.body && <p style={{ margin: 0, fontSize: 14, fontWeight: 500, color: '#4A4F57', lineHeight: 1.5 }}>{entry.body}</p>}
                {entry.internal_note && (
                  <div style={{ padding: '10px 12px', borderRadius: 12, background: '#F7F5EF', border: '1px solid #EAE8E2' }}>
                    <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', color: '#fff', background: '#dc2626', borderRadius: 4, padding: '1px 6px', marginBottom: 4, display: 'inline-block' }}>PRIVÁT</span>
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: '#4A4F57', lineHeight: 1.45 }}>{entry.internal_note}</p>
                  </div>
                )}
              </>
            )}

            {/* Delete + Save */}
            {canEdit && (
              <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={() => { setDiaryDetailSheet(null); handleDeleteDiaryEntry(entry.id); }} aria-label={tDiary('deleteEntry')}
                  style={{ flex: 2, height: 56, border: 0, borderRadius: 28, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
                </button>
                <button onClick={handleSaveDiaryDetail} disabled={savingDiaryDetail || !diaryDetailTitle.trim()}
                  style={{ flex: 10, height: 56, border: 0, borderRadius: 28, background: savingDiaryDetail || !diaryDetailTitle.trim() ? '#B9B5AA' : PROJ_BG, color: '#fff', fontSize: 16, fontWeight: 700, cursor: savingDiaryDetail || !diaryDetailTitle.trim() ? 'default' : 'pointer' }}>
                  {savingDiaryDetail ? '…' : t('costTargetSave')}
                </button>
              </div>
            )}
          </Sheet>
        );
      })()}

      {/* Actions menu */}
      {transfer.element}

      {mode === 'menu' && (
        <Sheet onClose={() => setMode(null)} ariaLabel={t('actionsMenuLabel')} maxHeight="96svh">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('myOptions')}</span>
            <CloseBtnDark onClick={() => setMode(null)} />
          </div>
          {showOwnerActions && <SheetRowInline icon="edit" label={t('editProject')} onClick={() => { if (guardReadOnly()) return; setMode(null); openEditSheet(); }} />}
          {showOwnerActions && !linkedQuote && <SheetRowInline icon="target" label={t('setCostTarget')} onClick={() => { if (guardReadOnly()) return; setCostTargetInput(project.cost_target != null ? String(project.cost_target) : ''); setMode('costTarget'); }} />}
          {showOwnerActions && project.status !== 'paused' && <SheetRowInline icon="pause" label={t('setPaused')} onClick={() => { if (guardReadOnly()) return; setMode('pause'); }} />}
          {(isOwner || isKollektivOwner) && project.status === 'paused' && <SheetRowInline icon="play" label={t('setActive')} onClick={() => { if (guardReadOnly()) return; setMode('continue'); }} />}
          {showOwnerActions && <SheetRowInline icon="close" label={t('setClosed')} onClick={() => { if (guardReadOnly()) return; setMode('close'); }} />}
          {isClosed && (isOwner || isKollektivOwner) && <SheetRowInline icon="play" label={t('reopen')} onClick={() => { if (guardReadOnly()) return; setMode('reopen'); }} />}
          {transfer.action && <SheetRowInline icon={transfer.action.type} label={transfer.action.label} onClick={() => { setMode(null); transfer.action.run(); }} />}
          <SheetRowInline icon="hist" label={t('historyTitle')} onClick={() => {
            setMode('hist');
            if (projHistory !== null) return;
            setHistLoading(true);
            apiFetch(`/api/projects/${projectId}/history?limit=20&offset=0`)
              .then(r => r.ok ? r.json() : { history: [] })
              .then(d => setProjHistory(d.history || []))
              .catch(() => setProjHistory([]))
              .finally(() => setHistLoading(false));
          }} />
          {(isOwner || isKollektivOwner) && !project?.is_seed && <SheetRowInline icon="trash" label={t('deleteProject')} onClick={() => setMode('delete')} danger />}
        </Sheet>
      )}

      {/* Edit sheet */}
      {mode === 'edit' && (
        <Sheet
          onClose={() => setMode(null)}
          ariaLabel={t('editProject')}
          maxHeight="94svh"
          footer={
            <button
              onClick={handleSaveEdit}
              disabled={savingEdit || !editForm.name.trim()}
              style={{ height: 60, border: 0, borderRadius: 30, background: editForm.name.trim() && !savingEdit ? PROJ_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}
            >
              {savingEdit ? '…' : t('costTargetSave')}
            </button>
          }
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('editProject')}</span>
              <CloseBtnDark onClick={() => setMode(null)} />
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)' }}>{tProj('nameLabel')} *</span>
              <input maxLength={LIMIT.name}
                type="text" autoFocus
                value={editForm.name}
                onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
                placeholder={tProj('namePlaceholder')}
                style={inputStyle}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)' }}>{tProj('clientLabel')}</span>
              <select
                value={editForm.clientId}
                onChange={e => setEditForm(f => ({ ...f, clientId: e.target.value }))}
                style={{ ...inputStyle, cursor: 'pointer' }}
              >
                <option value="">— {tProj('clientLabel')} —</option>
                {(clients || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>

            <div style={{ display: 'flex', gap: 10 }}>
              <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)' }}>{tProj('startLabel')}</span>
                <input type="date" value={editForm.startDate} onChange={e => setEditForm(f => ({ ...f, startDate: e.target.value }))} style={{ ...inputStyle, padding: '0 10px' }} />
              </label>
              <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)' }}>{tProj('endLabel')}</span>
                <input type="date" value={editForm.endDate} min={editForm.startDate || undefined} onChange={e => setEditForm(f => ({ ...f, endDate: e.target.value }))} style={{ ...inputStyle, padding: '0 10px' }} />
              </label>
            </div>
        </Sheet>
      )}

      {/* Delete confirm */}
      {mode === 'delete' && (
        <Sheet
          onClose={() => setMode(null)}
          ariaLabel={t('deleteProject')}
          footer={
            <>
              <button onClick={handleDeleteProject} style={{ height: 60, border: 0, borderRadius: 30, background: '#B71C1C', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>{t('deleteProject')}</button>
              <button onClick={() => setMode(null)} style={{ height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: 'var(--m-ink)', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>{tProj('cancel')}</button>
            </>
          }
        >
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('deleteProject')}</span>
          <span style={{ fontSize: 16, fontWeight: 500, lineHeight: 1.45, color: 'var(--m-ink)' }}>{t('deleteConfirm', { name: project.name })}</span>
        </Sheet>
      )}

      {/* Cost target sheet */}
      {mode === 'costTarget' && (
        <Sheet
          onClose={() => setMode(null)}
          ariaLabel={t('setCostTarget')}
          footer={
            <button onClick={handleSaveCostTarget} disabled={!costTargetInput || Number(costTargetInput) <= 0} style={{ height: 60, border: 0, borderRadius: 30, background: costTargetInput && Number(costTargetInput) > 0 ? PROJ_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>
              {t('costTargetSave')}
            </button>
          }
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('setCostTarget')}</span>
              <CloseBtnDark onClick={() => setMode(null)} />
            </div>
            <div style={{ position: 'relative' }}>
              <input
                type="number"
                inputMode="numeric"
                autoFocus
                value={costTargetInput}
                onChange={e => setCostTargetInput(e.target.value)}
                placeholder={t('costTargetPlaceholder')}
                style={{ width: '100%', boxSizing: 'border-box', height: 64, border: 0, borderRadius: 20, background: '#fff', padding: '0 72px 0 16px', fontSize: 22, fontWeight: 700, color: 'var(--m-ink)', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 10px 20px -16px rgba(14,17,22,0.4)', outline: 0 }}
              />
              <span style={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)', fontSize: 15, fontWeight: 700, color: '#5A5F68', pointerEvents: 'none' }}>{userCurrency || 'HUF'}</span>
            </div>
        </Sheet>
      )}

      {/* Status change sheets */}
      {(mode === 'pause' || mode === 'close' || mode === 'reopen' || mode === 'continue') && (
        <Sheet
          onClose={() => setMode(null)}
          ariaLabel={mode === 'pause' ? t('statusPausedTitle') : mode === 'close' ? t('statusClosedTitle') : mode === 'reopen' ? t('statusReopenTitle') : t('statusContinueTitle')}
          footer={
            <button
              onClick={() => handleStatusChange(mode === 'pause' ? 'paused' : mode === 'close' ? 'closed' : mode === 'reopen' ? 'active' : 'active')}
              disabled={savingStatus || !statusReason.trim()}
              style={{ height: 60, border: 0, borderRadius: 30, background: savingStatus || !statusReason.trim() ? '#B9B5AA' : PROJ_BG, color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}
            >
              {savingStatus ? '…' : t('confirmStatusChange')}
            </button>
          }
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>
              {mode === 'pause' ? t('statusPausedTitle') : mode === 'close' ? t('statusClosedTitle') : mode === 'reopen' ? t('statusReopenTitle') : t('statusContinueTitle')}
            </span>
            <CloseBtnDark onClick={() => setMode(null)} />
          </div>
          <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68' }}>
            {mode === 'pause' ? t('statusPausedPrompt') : mode === 'close' ? t('statusClosedPrompt') : mode === 'reopen' ? t('statusReopenPrompt') : t('statusContinuePrompt')}
          </span>
          <textarea maxLength={LIMIT.text}
            value={statusReason}
            onChange={e => setStatusReason(e.target.value)}
            placeholder={t('statusReasonPlaceholder')}
            rows={3}
            style={{ width: '100%', boxSizing: 'border-box', height: 88, border: 0, borderRadius: 20, background: '#fff', padding: '14px 16px', fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', resize: 'none', boxShadow: '0 1px 0 rgba(14,17,22,0.08)' }}
          />
        </Sheet>
      )}

      {/* Payment item sheet */}
      {paymentSheet && (() => {
        const canSave = !savingPayment && paymentForm.label.trim() && Number(paymentForm.amount) > 0;
        return (
        <Sheet
          onClose={closePaymentSheet}
          ariaLabel={t('addPaymentItem')}
          maxHeight="96svh"
          footer={
            <button onClick={() => handleAddPayment(false)} disabled={!canSave} style={{ height: 60, border: 0, borderRadius: 30, background: canSave ? PROJ_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSave ? 'pointer' : 'default', width: '100%' }}>
              {savingPayment ? '…' : t('addPaymentItem')}
            </button>
          }
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('addPaymentItem')}</span>
              <CloseBtnDark onClick={closePaymentSheet} />
            </div>

            {/* File picker — leads the form */}
            <button type="button" onClick={() => paymentFileRef.current?.click()} style={{ width: '100%', height: 64, border: `2px dashed ${paymentFile ? '#14532D' : '#D5D2C8'}`, borderRadius: 20, background: paymentFile ? '#E7F4EC' : '#fff', color: paymentFile ? '#14532D' : '#5A5F68', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, cursor: 'pointer', transition: 'all 0.15s' }}>
              {paymentFile ? (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                  <span style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{paymentFile.name}</span>
                </>
              ) : (
                <>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                  {t('attachFile')}
                </>
              )}
            </button>
            <input ref={paymentFileRef} type="file" accept="image/*,application/pdf" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPaymentFile(f); }} />

            {/* Label */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('paymentLabelField')} *</span>
              <input maxLength={LIMIT.name} type="text" value={paymentForm.label} onChange={e => setPaymentForm(f => ({ ...f, label: e.target.value }))} placeholder={t('paymentLabelPlaceholder')} style={inputStyle} />
            </label>

            {/* Amount + Due date */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('paymentAmountField')} *</span>
                <div style={{ position: 'relative' }}>
                  <input type="number" inputMode="numeric" min="0" value={paymentForm.amount} onChange={e => setPaymentForm(f => ({ ...f, amount: e.target.value }))} placeholder="0" style={{ ...inputStyle, paddingRight: 44 }} />
                  <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>{userCurrency}</span>
                </div>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('paymentDueField')}</span>
                <input type="date" value={paymentForm.due_date} onChange={e => setPaymentForm(f => ({ ...f, due_date: e.target.value }))} style={{ ...inputStyle, padding: '0 10px' }} />
              </label>
            </div>

            {/* Note */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('paymentNoteField')}</span>
              <textarea maxLength={LIMIT.text} value={paymentForm.note} onChange={e => setPaymentForm(f => ({ ...f, note: e.target.value }))} placeholder={t('paymentNotePlaceholder')} rows={2} style={{ width: '100%', boxSizing: 'border-box', height: 72, border: 0, borderRadius: 20, background: '#fff', padding: '14px 16px', fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', resize: 'none', boxShadow: '0 1px 0 rgba(14,17,22,0.08)', outline: 0 }} />
            </label>

        </Sheet>
        );
      })()}

      {/* Payment item edit sheet */}
      {editPaymentItem && (
        <Sheet onClose={() => setEditPaymentItem(null)} ariaLabel={t('addPaymentItem')} maxHeight="94svh">
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 20, color: 'var(--m-ink)', display: 'block' }}>{editPaymentItem.label || '—'}</b>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 28, color: 'var(--m-ink)', display: 'block', marginTop: 2 }}>{formatMoney(Number(editPaymentItem.amount_huf || 0), userCurrency)}</span>
              {editPaymentItem.due_date && <span style={{ fontSize: 13, fontWeight: 600, color: '#8A8F97', display: 'block', marginTop: 4 }}>{formatDate(editPaymentItem.due_date)}</span>}
            </div>
            <CloseBtnDark onClick={() => setEditPaymentItem(null)} />
          </div>

          {/* Status chips */}
          <div>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#8A8F97', display: 'block', marginBottom: 8 }}>{t('asideStatusLabel')}</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[
                { key: 'pending',   label: t('statusPending'),   bg: '#E3E7EE', fg: '#263248' },
                { key: 'sent',      label: t('statusSent'),      bg: '#E0F2FE', fg: '#0369A1' },
                { key: 'paid',      label: t('statusPaid'),      bg: '#E7F4EC', fg: '#14532D' },
                { key: 'cancelled', label: t('statusCanceled'),  bg: '#FDECEC', fg: '#9B1C1C' },
              ].map(s => {
                const on = editPaymentStatus === s.key;
                return (
                  <button key={s.key} onClick={() => setEditPaymentStatus(s.key)}
                    style={{ height: 36, padding: '0 14px', border: 'none', borderRadius: 18, background: on ? s.fg : '#fff', color: on ? '#fff' : '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer', boxShadow: 'none' }}>
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#8A8F97' }}>{t('notesMenuLabel')}</span>
            <textarea maxLength={LIMIT.text} value={editPaymentNote} onChange={e => setEditPaymentNote(e.target.value)} placeholder={t('notesPlaceholder')} rows={3}
              style={{ width: '100%', boxSizing: 'border-box', minHeight: 80, border: 'none', borderRadius: 14, background: '#fff', padding: '12px 14px', fontSize: 15, fontWeight: 500, color: 'var(--m-ink)', resize: 'none', outline: 'none' }} />
          </label>

          {/* File card */}
          {editPaymentItem.files?.length > 0 && (() => {
            const f = editPaymentItem.files[0];
            const isPdf = /\.pdf(\?|$)/i.test(f.file_url || '') || /\.pdf$/i.test(f.file_name || '');
            const handleOpen = () => isPdf
              ? window.open(f.file_url, '_blank')
              : setLightboxPreview(f.file_url);
            return (
              <button type="button" onClick={handleOpen}
                style={{ width: '100%', boxSizing: 'border-box', height: 72, border: 'none', borderRadius: 16, background: '#fff', display: 'flex', alignItems: 'center', gap: 12, padding: '0 14px', cursor: 'pointer', textAlign: 'left', boxShadow: CARD_SHADOW }}>
                <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 13, background: isPdf ? '#FEE2E2' : '#E3E7EE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {isPdf
                    ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#B91C1C" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="12" y2="17"/></svg>
                    : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={PROJ_BG} strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9l4-4 4 4 4-4 4 4"/><path d="M3 15l4 4 4-4 4 4"/></svg>
                  }
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.file_name || (isPdf ? 'document.pdf' : 'image')}</b>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#8A8F97' }}>{isPdf ? `PDF · ${t('tapToOpen')}` : t('tapToOpen')}</span>
                </span>
              </button>
            );
          })()}

          {/* Delete · Send · Save */}
          <div style={{ display: 'flex', gap: 8, marginTop: 50 }}>
            <button onClick={() => { setEditPaymentItem(null); setDeleteConfirmItem(editPaymentItem); }}
              style={{ flex: 2, height: 52, border: 'none', borderRadius: 26, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <Trash2 size={18} />
            </button>
            <button onClick={() => { if (guardReadOnly()) return; setEditPaymentItem(null); setInvoiceSendEmail(client?.email || ''); setSendConfirmItem(editPaymentItem); }}
              disabled={!(editPaymentItem.files?.length > 0 && editPaymentStatus !== 'paid')}
              style={{ flex: 5, height: 52, border: 'none', borderRadius: 26, background: editPaymentItem.files?.length > 0 && editPaymentStatus !== 'paid' ? '#E0F2FE' : '#F4F2EC', color: editPaymentItem.files?.length > 0 && editPaymentStatus !== 'paid' ? '#0369A1' : '#B9B5AA', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: editPaymentItem.files?.length > 0 && editPaymentStatus !== 'paid' ? 'pointer' : 'default' }}>
              <Send size={15} />
              {t('sendInvoice')}
            </button>
            <button onClick={handleSaveEditPayment} disabled={editPaymentSaving}
              style={{ flex: 5, height: 52, border: 'none', borderRadius: 26, background: editPaymentSaving ? '#B9B5AA' : PROJ_BG, color: '#fff', fontSize: 15, fontWeight: 700, cursor: editPaymentSaving ? 'default' : 'pointer' }}>
              {editPaymentSaving ? '…' : t('costTargetSave')}
            </button>
          </div>
        </Sheet>
      )}

      {/* Delete confirmation sheet */}
      {deleteConfirmItem && (
        <Sheet
          onClose={() => setDeleteConfirmItem(null)}
          ariaLabel={t('deletePaymentItem')}
          footer={
            <>
              <button onClick={() => { handleDeletePaymentItem(deleteConfirmItem.id); setDeleteConfirmItem(null); }} style={{ height: 60, border: 0, borderRadius: 30, background: '#B71C1C', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>
                {t('deletePaymentItem')}
              </button>
              <button onClick={() => setDeleteConfirmItem(null)} style={{ height: 52, border: 0, borderRadius: 26, background: '#EFEDE6', color: 'var(--m-ink)', fontSize: 15, fontWeight: 700, cursor: 'pointer', width: '100%' }}>{tProj('cancel')}</button>
            </>
          }
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('deletePaymentItem')}</span>
              <CloseBtnDark onClick={() => setDeleteConfirmItem(null)} />
            </div>
            <span style={{ fontSize: 15, fontWeight: 500, color: '#5A5F68', lineHeight: 1.5 }}>{t('deleteInvoiceConfirmBody')}</span>
        </Sheet>
      )}

      {/* Send invoice to client sheet */}
      {sendInvoiceSheet && (() => {
        const inv = sendInvoiceSheet;
        const canSend = !sendingInvoice && (sendToEmail.trim().includes('@') || !!client?.email);
        return (
          <Sheet
            onClose={() => { setSendInvoiceSheet(null); setPreviewHtml(null); }}
            ariaLabel={t('sendToClientSheet')}
            maxHeight="94svh"
            footer={
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => handleSendInvoice({ invoiceId: inv.id, preview: true })}
                    style={{ flex: 6, height: 60, border: 0, borderRadius: 30, background: '#DBEAFE', color: '#1D4ED8', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                    {t('sendPreviewBtn')}
                  </button>
                  <button onClick={() => handleSendInvoice({ invoiceId: inv.id })} disabled={!canSend}
                    style={{ flex: 6, height: 60, border: 0, borderRadius: 30, background: canSend ? PROJ_BG : '#B9B5AA', color: '#fff', fontSize: 16, fontWeight: 700, cursor: canSend ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    {sendingInvoice ? '…' : (
                      <>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>
                        {t('sendDoSendBtn')}
                      </>
                    )}
                  </button>
                </div>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#8A8F97', textAlign: 'center' }}>{t('sendBccNote')}</span>
              </div>
            }
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('sendToClientSheet')}</span>
              <CloseBtnDark onClick={() => { setSendInvoiceSheet(null); setPreviewHtml(null); }} />
            </div>

            {/* Invoice summary chip */}
            <div style={{ background: '#fff', borderRadius: 14, padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 8px 16px -10px rgba(14,17,22,0.25)' }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-ink)', flex: 1, minWidth: 0, lineHeight: 1.4 }}>{inv.description || t('invoiceNumberField')}</span>
              <span style={{ fontSize: 15, fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, color: PROJ_BG, flexShrink: 0, alignSelf: 'flex-start' }}>{formatMoney(Number(inv.value_huf || 0), userCurrency)}</span>
            </div>

            {/* Email input */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('invoiceSendEmailLabel')}</span>
              <input maxLength={LIMIT.email} type="email" autoComplete="email" value={sendToEmail} onChange={e => setSendToEmail(e.target.value)} placeholder="ugyfel@email.hu"
                style={{ width: '100%', boxSizing: 'border-box', height: 52, border: 0, borderRadius: 18, background: '#fff', padding: '0 16px', fontSize: 15, fontWeight: 500, color: 'var(--m-ink)', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 10px 20px -16px rgba(14,17,22,0.4)', outline: 0 }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: '#8A8F97' }}>
                {client?.email ? t('invoiceSendEmailPrefilled') : t('invoiceSendNoEmailHint')}
              </span>
            </label>

            {/* Custom message */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('sendCustomMessageLabel')}</span>
              <textarea maxLength={LIMIT.text} value={sendCustomMsg} onChange={e => setSendCustomMsg(e.target.value)} placeholder={t('sendCustomMessagePh')} rows={4}
                style={{ width: '100%', boxSizing: 'border-box', border: 0, borderRadius: 18, background: '#fff', padding: '14px 16px', fontSize: 15, fontWeight: 500, color: 'var(--m-ink)', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 10px 20px -16px rgba(14,17,22,0.4)', outline: 0, resize: 'none', fontFamily: 'inherit', lineHeight: 1.6 }} />
            </label>

          </Sheet>
        );
      })()}

      {/* Email preview sheet — stacks on top of send sheet, full screen */}
      {previewHtml && (
        <Sheet onClose={() => setPreviewHtml(null)} ariaLabel={t('sendEmailPreviewTitle')} title={t('sendEmailPreviewTitle')} maxHeight="92svh">
          <div style={{ background: '#fff', borderRadius: 16, overflow: 'hidden', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 8px 16px -10px rgba(14,17,22,0.25)' }}>
            <iframe srcDoc={previewHtml} style={{ width: '100%', height: 840, border: 'none', display: 'block' }} title="email preview" sandbox="allow-same-origin" />
          </div>
        </Sheet>
      )}


      {/* Diary add sheet */}
      {diarySheet && (() => {
        const canSaveDiary = !savingDiary && diaryForm.title.trim();
        return (
        <Sheet
          onClose={() => setDiarySheet(false)}
          ariaLabel={tDiary('addEntry')}
          maxHeight="94svh"
          footer={
            <button onClick={handleAddDiary} disabled={!canSaveDiary} style={{ height: 60, border: 0, borderRadius: 30, background: canSaveDiary ? PROJ_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSaveDiary ? 'pointer' : 'default', width: '100%' }}>
              {savingDiary ? '…' : tDiary('addEntry')}
            </button>
          }
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{tDiary('addEntry')}</span>
              <CloseBtnDark onClick={() => setDiarySheet(false)} />
            </div>

            {/* Contributor note */}
            {!isOwner && !isKollektivOwner && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', borderRadius: 12, background: 'rgba(100,116,139,0.08)', border: '1px solid rgba(100,116,139,0.2)' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 2 }}>{tDiary('memberNoteTitle')}</div>
                  <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>{tDiary('memberNoteSub')}</div>
                </div>
              </div>
            )}

            {/* Title */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryTitle')} *</span>
              <input maxLength={LIMIT.name} autoFocus type="text" value={diaryForm.title} onChange={e => setDiaryForm(f => ({ ...f, title: e.target.value }))} placeholder={tDiary('entryTitlePlaceholder')} style={inputStyle} />
            </label>

            {/* Date + Work type */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryDate')}</span>
                <input type="date" value={diaryForm.date || new Date().toISOString().slice(0, 10)} onChange={e => setDiaryForm(f => ({ ...f, date: e.target.value }))} style={{ ...inputStyle, padding: '0 10px' }} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryWorkType')}</span>
                <input maxLength={LIMIT.name} type="text" value={diaryForm.workType} onChange={e => setDiaryForm(f => ({ ...f, workType: e.target.value }))} placeholder={tDiary('entryWorkTypePlaceholder')} style={inputStyle} />
              </label>
            </div>


            {/* Public body */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>
                {tDiary('clientMessage')}
              </span>
              <textarea maxLength={LIMIT.long} value={diaryForm.body} onChange={e => setDiaryForm(f => ({ ...f, body: e.target.value }))} placeholder={tDiary('entryBodyPlaceholder')} rows={3} style={{ width: '100%', boxSizing: 'border-box', height: 88, border: 0, borderRadius: 20, background: '#fff', padding: '14px 16px', fontSize: 14, fontWeight: 500, color: 'var(--m-ink)', resize: 'none', boxShadow: '0 1px 0 rgba(14,17,22,0.08)', outline: 0 }} />
            </label>

            {/* Is public toggle — owner only */}
            {(isOwner || isKollektivOwner) && <button type="button" onClick={() => setDiaryForm(f => ({ ...f, isPublic: !f.isPublic }))}
              style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', boxSizing: 'border-box', padding: '14px 16px', border: 0, borderRadius: 20, background: diaryForm.isPublic ? '#E8F4EC' : '#F7F5EF', cursor: 'pointer', textAlign: 'left' }}>
              <span style={{ flexShrink: 0, width: 36, height: 20, borderRadius: 10, background: diaryForm.isPublic ? '#14532D' : '#B0ADA6', position: 'relative', transition: 'background 0.2s' }}>
                <span style={{ position: 'absolute', top: 2, left: diaryForm.isPublic ? 18 : 2, width: 16, height: 16, borderRadius: 8, background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
                <b style={{ fontSize: 14, color: diaryForm.isPublic ? '#14532D' : 'var(--m-ink)' }}>{diaryForm.isPublic ? tDiary('entryPublicOn') : tDiary('entryPublicOff')}</b>
                <span style={{ fontSize: 12, fontWeight: 500, color: '#5A5F68' }}>{tDiary('entryPublicHint')}</span>
              </span>
            </button>}

            {/* Private note */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#5A5F68', display: 'flex', alignItems: 'center', gap: 6 }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 11h12v9H6zM9 11V8a3 3 0 016 0v3"/></svg>
                {tDiary('entryInternalNote')}
                <span style={{ marginLeft: 4, fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', color: '#fff', background: '#dc2626', borderRadius: 4, padding: '1px 6px' }}>PRIVÁT</span>
              </span>
              <textarea maxLength={LIMIT.text} value={diaryForm.internalNote} onChange={e => setDiaryForm(f => ({ ...f, internalNote: e.target.value }))} placeholder={tDiary('entryInternalNotePlaceholder')} rows={2} style={{ width: '100%', boxSizing: 'border-box', height: 72, border: 0, borderRadius: 20, background: '#fff', padding: '14px 16px', fontSize: 14, fontWeight: 500, color: 'var(--m-ink)', resize: 'none', boxShadow: '0 1px 0 rgba(14,17,22,0.08)', outline: 0 }} />
            </label>

            {/* Photo picker */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('uploadPhotos')} ({diaryFiles.length}/{MAX_DIARY_PHOTOS})</span>
              {diaryPreviews.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {diaryPreviews.map((p, i) => (
                    <div key={i} style={{ position: 'relative', width: 72, height: 72, borderRadius: 12, overflow: 'hidden', border: '1.5px solid #E5E3DC', background: '#F4F2EC', flexShrink: 0 }}>
                      <button type="button" onClick={() => setLightboxDiaryDraft({ items: diaryPreviews.map(x => ({ url: x.url, mime_type: x.isVideo ? 'video/mp4' : 'image/jpeg' })), startIndex: i })}
                        style={{ width: '100%', height: '100%', border: 0, padding: 0, background: 'transparent', cursor: 'zoom-in', display: 'block' }}>
                        {p.isVideo ? (
                          <div style={{ width: '100%', height: '100%', background: '#000', position: 'relative' }}>
                            {p.thumbnail
                              ? <img src={p.thumbnail} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                              : null}
                            <span style={{ position: 'absolute', bottom: 3, right: 4 }}>
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>
                            </span>
                          </div>
                        ) : p.url ? (
                          <img src={p.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                        ) : null}
                      </button>
                      <button type="button" onClick={() => {
                        setDiaryFiles(prev => prev.filter((_, j) => j !== i));
                        setDiaryPreviews(prev => { const r = prev[i]; if (r?.url) URL.revokeObjectURL(r.url); return prev.filter((_, j) => j !== i); });
                      }} style={{ position: 'absolute', top: 2, right: 2, width: 20, height: 20, border: 0, borderRadius: 10, background: 'rgba(0,0,0,0.55)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {diaryFiles.length < MAX_DIARY_PHOTOS && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" onClick={() => { if (guardReadOnly()) return; diaryCameraRef.current?.click(); }} style={{ flex: 1, height: 44, border: `1.5px dashed #B0ADA6`, borderRadius: 22, background: 'transparent', color: '#5A5F68', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>
                    {tDiary('entryCamera')}
                  </button>
                  <button type="button" onClick={() => { if (guardReadOnly()) return; diaryGalleryRef.current?.click(); }} style={{ flex: 1, height: 44, border: `1.5px dashed #B0ADA6`, borderRadius: 22, background: 'transparent', color: '#5A5F68', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M21 19V5H3v14l5-5 4 4 3-3z"/><circle cx="8.5" cy="8.5" r="1.5"/></svg>
                    {tDiary('entryGallery')}
                  </button>
                </div>
              )}
              <input ref={diaryCameraRef} type="file" accept="image/*,video/*" capture="environment" style={{ display: 'none' }} onChange={async e => {
                const files = Array.from(e.target.files || []);
                e.target.value = '';
                if (!files.length) return;
                const remaining = MAX_DIARY_PHOTOS - diaryFiles.length;
                const toAdd = files.slice(0, remaining);
                const processed = await Promise.all(toAdd.map(processMediaFile));
                setDiaryFiles(prev => [...prev, ...processed]);
                const previews = await Promise.all(processed.map(async f => {
                  const url = URL.createObjectURL(f);
                  const isVideo = f.type?.startsWith('video/');
                  const thumbnail = isVideo ? await generateVideoThumbnail(url) : null;
                  return { isVideo, url, thumbnail, name: f.name };
                }));
                setDiaryPreviews(prev => [...prev, ...previews]);
              }} />
              <input ref={diaryGalleryRef} type="file" accept="image/*,video/*" multiple style={{ display: 'none' }} onChange={async e => {
                const files = Array.from(e.target.files || []);
                e.target.value = '';
                if (!files.length) return;
                const remaining = MAX_DIARY_PHOTOS - diaryFiles.length;
                const toAdd = files.slice(0, remaining);
                const processed = await Promise.all(toAdd.map(processMediaFile));
                setDiaryFiles(prev => [...prev, ...processed]);
                const previews = await Promise.all(processed.map(async f => {
                  const url = URL.createObjectURL(f);
                  const isVideo = f.type?.startsWith('video/');
                  const thumbnail = isVideo ? await generateVideoThumbnail(url) : null;
                  return { isVideo, url, thumbnail, name: f.name };
                }));
                setDiaryPreviews(prev => [...prev, ...previews]);
              }} />
            </div>

        </Sheet>
        );
      })()}

      {/* Labour add sheet */}
      {labourSheet && (() => {
        const canSaveLabour = !savingLabour && labourForm.work_type.trim() && labourForm.quantity > 0 && labourForm.unit_price;
        return (
        <Sheet
          onClose={() => setLabourSheet(false)}
          ariaLabel={t('labourSheet')}
          maxHeight="94svh"
          footer={
            <button onClick={handleAddLabour} disabled={!canSaveLabour} style={{ height: 60, border: 0, borderRadius: 30, background: canSaveLabour ? PROJ_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSaveLabour ? 'pointer' : 'default', width: '100%' }}>
              {savingLabour ? '…' : t('saveLabour')}
            </button>
          }
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('labourSheet')}</span>
              <CloseBtnDark onClick={() => setLabourSheet(false)} />
            </div>
            {/* Work type */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('labourType')}</span>
              <input maxLength={LIMIT.name} type="text" autoFocus placeholder={t('labourType')} value={labourForm.work_type} onChange={e => setLabourForm(f => ({ ...f, work_type: e.target.value }))} style={inputStyle} />
            </label>

            {/* Date range */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('labourDate')}</span>
                <input type="date" value={labourForm.date} onChange={e => setLabourForm(f => ({ ...f, date: e.target.value }))} style={{ ...inputStyle, padding: '0 10px' }} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('labourDateEnd')}</span>
                <input type="date" value={labourForm.end_date} onChange={e => setLabourForm(f => ({ ...f, end_date: e.target.value }))} style={{ ...inputStyle, padding: '0 10px' }} />
              </label>
            </div>

            {/* Quantity stepper + unit chips */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('labourQty')}</span>
              <div style={{ display: 'grid', gridTemplateColumns: '4fr 8fr', gap: 12, alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <button type="button" onClick={() => setLabourForm(f => ({ ...f, quantity: Number(f.quantity) + 1 }))} aria-label="+1"
                    style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: PROJ_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                  </button>
                  <input
                    type="text" inputMode="decimal"
                    value={labourForm.quantity || 0}
                    onChange={e => { const v = parseFloat(e.target.value.replace(/,/g, '.')); setLabourForm(f => ({ ...f, quantity: isNaN(v) ? 0 : v })); }}
                    onFocus={e => e.target.select()}
                    style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, width: 72, textAlign: 'center', border: 0, background: 'transparent', outline: 'none', color: 'var(--m-ink)', padding: '10px 0' }}
                  />
                  <button type="button" onClick={() => setLabourForm(f => ({ ...f, quantity: Math.max(0, Number(f.quantity) - 1) }))} aria-label="-1"
                    style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#F0EEE8', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {LABOUR_UNITS.map(u => (
                    <button key={u} type="button" onClick={() => setLabourForm(f => ({ ...f, unit: u }))}
                      style={{ height: 44, padding: '0 14px', border: `1.5px solid ${labourForm.unit === u ? PROJ_BG : '#D5D2C8'}`, borderRadius: 22, background: labourForm.unit === u ? '#E3E7EE' : '#fff', color: labourForm.unit === u ? PROJ_BG : '#4A4F57', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                      {UNIT_I18N[u] ? tSD(UNIT_I18N[u]) : u}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Unit price + Total — 50/50 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('labourUnitPrice')}</span>
                <div style={{ position: 'relative' }}>
                  <input type="number" inputMode="numeric" min="0" placeholder="0" value={labourForm.unit_price}
                    onChange={e => setLabourForm(f => ({ ...f, unit_price: e.target.value }))}
                    style={{ ...inputStyle, width: '100%', boxSizing: 'border-box', paddingRight: 42 }} />
                  <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>{userCurrency}</span>
                </div>
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('labourTotal')}</span>
                {(() => {
                  const total = Math.round((labourForm.quantity || 0) * (parseFloat(labourForm.unit_price) || 0));
                  return (
                    <div style={{ position: 'relative', height: 56, borderRadius: 18, background: total > 0 ? '#E3E7EE' : '#F7F5EF', display: 'flex', alignItems: 'center', paddingLeft: 14, paddingRight: 42, boxSizing: 'border-box' }}>
                      <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: total > 0 ? 18 : 15, fontWeight: 700, letterSpacing: '-0.02em', color: total > 0 ? PROJ_BG : '#B0ADA6', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {total > 0 ? total.toLocaleString('hu-HU') : '0'}
                      </span>
                      <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: total > 0 ? PROJ_BG : '#B0ADA6', pointerEvents: 'none' }}>{userCurrency}</span>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Notes */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{t('labourNotes')}</span>
              <textarea maxLength={LIMIT.text} placeholder={t('labourNotes')} value={labourForm.notes} onChange={e => setLabourForm(f => ({ ...f, notes: e.target.value }))} rows={2} style={{ width: '100%', boxSizing: 'border-box', height: 72, border: 0, borderRadius: 20, background: '#fff', padding: '14px 16px', fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', resize: 'none', boxShadow: '0 1px 0 rgba(14,17,22,0.08)', outline: 0 }} />
            </label>

            {/* Eigenleistung toggle */}
            <button
              type="button"
              onClick={() => setLabourForm(f => ({ ...f, counts_as_expense: !f.counts_as_expense }))}
              aria-pressed={labourForm.counts_as_expense}
              style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', boxSizing: 'border-box', padding: '14px 16px', border: 0, borderRadius: 20, background: labourForm.counts_as_expense ? '#E8F4EC' : '#FFF1E0', cursor: 'pointer', textAlign: 'left' }}
            >
              <span style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 9, border: `2px solid ${labourForm.counts_as_expense ? '#14532D' : '#B0ADA6'}`, background: labourForm.counts_as_expense ? '#14532D' : 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {labourForm.counts_as_expense && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
              </span>
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
                <b style={{ fontSize: 14, color: labourForm.counts_as_expense ? '#14532D' : '#8A4200' }}>{t('labourCountsAsExpense')}</b>
                <span style={{ fontSize: 12, fontWeight: 500, color: '#5A5F68' }}>{labourForm.counts_as_expense ? t('labourCountsAsExpenseOn') : t('labourCountsAsExpenseOff')}</span>
              </span>
            </button>

        </Sheet>
        );
      })()}

      {mode === 'hist' && (
        <HistorySheet
          title={t('historyTitle')}
          history={projHistory}
          loading={histLoading}
          emptyText={t('noHistory')}
          onClose={() => setMode(null)}
          accentColor={PROJ_BG}
          userCurrency={userCurrency}
          actionLabels={{
            'project.created':        t('histActionProjectCreated'),
            'project.edited':         t('histActionProjectEdited'),
            'project.deleted':        t('histActionProjectDeleted'),
            'project.status_changed': t('histActionProjectStatusChanged'),
            'project.members_updated':t('histActionProjectMembersUpdated'),
            'room.created':            t('histActionRoomCreated'),
            'room.edited':             t('histActionRoomEdited'),
            'room.deleted':            t('histActionRoomDeleted'),
            'invoice.added':          t('histActionInvoiceAdded'),
            'invoice.edited':         t('histActionInvoiceEdited'),
            'invoice.deleted':        t('histActionInvoiceDeleted'),
            'labour.added':           t('histActionLabourAdded'),
            'labour.edited':          t('histActionLabourEdited'),
            'labour.deleted':         t('histActionLabourDeleted'),
            'diary.created':          t('histActionDiaryCreated'),
            'payment.created':        t('histActionPaymentCreated'),
            'invoice.created':        t('histActionClientInvoiceCreated'),
            'invoice.sent':           t('histActionClientInvoiceSent'),
          }}
          getDetailRows={(details) => [
            details.value_huf   && { label: t('histActionInvoiceAdded'), value: formatMoney(details.value_huf, userCurrency) },
            details.labour_type && { label: t('labourType'),              value: details.labour_type },
            details.hours != null && details.unit && { label: t('labourQty'), value: `${details.hours} ${details.unit}` },
            details.recipient   && { label: t('histDetailRecipient'),       value: details.recipient },
            details.reason      && { label: t('historyReason'),           value: details.reason },
            details.error       && { label: 'Error',                      value: details.error },
          ].filter(Boolean)}
        />
      )}

      {lightboxInv && (
        <Lightbox
          media={[{ url: invoiceFileSrc(lightboxInv.image_url, lightboxInv.id), alt: lightboxInv.description || '' }]}
          startIndex={0}
          onClose={() => setLightboxInv(null)}
        />
      )}

      {lightboxDiary && (
        <Lightbox
          media={lightboxDiary.photos.map(p => ({ url: p.drive_view_url, thumbnail_url: p.thumbnail_url, mime_type: p.mime_type }))}
          startIndex={lightboxDiary.startIndex}
          onClose={() => setLightboxDiary(null)}
        />
      )}

      {lightboxPreview && (
        <Lightbox
          media={[{ url: lightboxPreview, alt: '' }]}
          startIndex={0}
          onClose={() => setLightboxPreview(null)}
        />
      )}

      {lightboxDiaryDraft && (
        <Lightbox
          media={lightboxDiaryDraft.items}
          startIndex={lightboxDiaryDraft.startIndex}
          onClose={() => setLightboxDiaryDraft(null)}
        />
      )}

      <UpgradePrompt target="basic" isOpen={portalGate} onClose={() => setPortalGate(false)} />
      <AlertModal
        isOpen={alertModal.open}
        onClose={() => setAlertModal({ open: false, message: '' })}
        message={alertModal.message}
        variant={alertModal.variant}
      />
      <SectionModal
        isOpen={sectionModalOpen}
        onClose={() => { setSectionModalOpen(false); setEditingSection(null); }}
        room={editingSection}
        onSave={handleSaveSection}
        canEdit={!isClosed && !isCollectiveFrozen && !isReadOnly}
        onDelete={editingSection && (showOwnerActions || editingSection?.created_by === currentUser?.id) ? () => { setSectionModalOpen(false); handleDeleteSection(editingSection); } : undefined}
      />
    </div>
  );
}

export default function ProjectDetailMobile({ projectId }) {
  return <ReadOnlyUpgradeMobileProvider><ProjectDetailMobileInner projectId={projectId} /></ReadOnlyUpgradeMobileProvider>;
}
