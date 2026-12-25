'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import useClientRights from '@/hooks/useClientRights';
import ClientOwnerOnly from '@/components/ClientOwnerOnly';
import { useApp } from '@/context/AppContext';
import useJobClient from '@/hooks/useJobClient';
import ProjectClientField from '@/components/ProjectClientField';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';
import PageSpinner from '@/components/PageSpinner';
import { NotifSheet, MessagesSheet, MenuSheet } from '@/components/mobile/pods/Sheets';
import BottomSheet from '@/components/mobile/BottomSheet';
import AudioRecorder from '@/components/AudioRecorder';
import DrawingPad from '@/components/DrawingPad';
import useOnline from '@/hooks/useOnline';
import { useScrollLock } from '@/hooks/useScrollLock';
import AnalyzeLayoutSheet from './AnalyzeLayoutSheet';
import { RoomEditorSheet } from './RoomEditorMobile';
import ReadOnlyBanner from '@/components/ReadOnlyBanner';
import { MobileWorkspaceFrozenBanner } from '@/components/mobile/WorkspaceStatusBanners';
import UpgradeModal from '@/components/UpgradeModal';
import { useReadOnlyUpgrade } from '@/hooks/useReadOnlyUpgrade';
import { ReadOnlyUpgradeProvider, ReadOnlyUpgradeMobileProvider } from '@/context/ReadOnlyUpgradeContext';
import Sheet from '@/components/mobile/Sheet';
import { ItemSheet, SwipeToDismiss } from './ItemsMobile';
import TemplatePicker from '@/app/[locale]/ajanlatok/mobile/TemplatePicker';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';
import { PHOTOS_PER_SECTION } from '@/lib/featureGates';
import { useDocumentTransfer } from '@/hooks/useDocumentTransfer';
import { newDocumentPath } from '@/lib/cardSteps';

const SURVEY_BG   = '#0A7F72';
const SURVEY_DEEP = '#121110';
const CARD_SHADOW = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.70), 0 3px 6px -2px rgba(0,0,0,0.30)';

const ITEM_TYPE_BG = {
  material:  '#eff6ff',
  labour:    '#fff7ed',
  equipment: '#f0f9ff',
  transport: '#fdf4ff',
  other:     '#f1f5f9',
};
const ITEM_TYPE_FG = {
  material:  '#1d4ed8',
  labour:    '#c2410c',
  equipment: '#0369a1',
  transport: '#a21caf',
  other:     '#475569',
};

const PHOTO_GRADS = [
  'linear-gradient(135deg,#D8C7B1,#B09A7F)',
  'linear-gradient(135deg,#C9CFDB,#9AA3B5)',
  'linear-gradient(135deg,#BFC8C4,#8FA19B)',
  'linear-gradient(135deg,#D3C8CF,#A593A0)',
];

const WINDOW_M2 = 1.5;
const DOOR_M2   = 2.0;

function f(n) { return String(Number(n).toFixed(1)).replace('.', ','); }

function StatusBadge({ status, archived, t }) {
  const cfg = {
    active:   { bg: '#fff',    fg: '#0A5C53', label: t('statusActive'),   check: false },
    done:     { bg: '#fff',    fg: '#0F172A', label: t('statusDone'),     check: true  },
    reopened: { bg: '#FFF1E0', fg: '#8A4200', label: t('statusReopened'), check: false },
    inactive: { bg: '#EEEEEE', fg: '#555555', label: t('statusInactive'), check: false },
  };
  const key = archived ? 'inactive' : (status || 'active');
  const c = cfg[key] || cfg.active;
  return (
    <span style={{ height: 32, padding: '0 12px', borderRadius: 16, fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, background: c.bg, color: c.fg, flexShrink: 0 }}>
      {c.check && (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12l5 5 9-10"/>
        </svg>
      )}
      {c.label}
    </span>
  );
}

function SheetRow({ icon, label, onClick, danger, ibg }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: '100%', minHeight: 60, boxSizing: 'border-box', padding: '10px 14px',
        border: 0, borderRadius: 22, background: '#fff', color: danger ? '#B71C1C' : '#0E1116',
        textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12,
        fontSize: 16, fontWeight: 700, cursor: 'pointer',
        boxShadow: 'inset 0 1px 0 #fff, 0 12px 22px -18px rgba(0,0,0,0.35)',
      }}
    >
      <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: ibg || (danger ? '#FDECEC' : '#F1F1F3'), color: danger ? '#B71C1C' : '#1A1D23', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </span>
      {label}
    </button>
  );
}

function ConfirmSheet({ title, msg, btn, bg, onConfirm, onClose }) {
  return (
    <>
      <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, color: '#0E1116', lineHeight: 1.1 }}>{title}</span>
      <span style={{ fontSize: 16, fontWeight: 500, lineHeight: 1.45, color: '#4A4F57' }}>{msg}</span>
    </>
  );
}

function ConfirmSheetButtons({ btn, bg, onConfirm, onClose }) {
  const tc = useTranslations('common');
  return (
    <div style={{ display: 'flex', gap: 10 }}>
      <button type="button" onClick={onClose} aria-label={tc('cancel')}
        style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
      <button type="button" onClick={onConfirm}
        style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: bg || '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer' }}>
        {btn}
      </button>
    </div>
  );
}

function MetaSheet({ survey, clients, onSave, onClose }) {
  const t = useTranslations('surveyDetail');
  const [title,    setTitle]    = useState(survey.title || '');
  const [date,     setDate]     = useState(survey.date || '');
  const [location, setLocation] = useState(survey.location || '');
  const [clientId, setClientId] = useState(survey.client_id || '');
  const jobClient = useJobClient(survey.job_id);
  const canSetClient = useClientRights(survey.collective_id);
  const [notes,    setNotes]    = useState(survey.notes || '');
  const [saving,   setSaving]   = useState(false);

  const FLD = { height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 10px 20px -16px rgba(14,17,22,0.4)', width: '100%', boxSizing: 'border-box' };

  const handleSave = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSave({ title: title.trim(), date: date || null, location: location.trim() || null, client_id: clientId || null, notes: notes.trim() || null });
      onClose();
    } catch {}
    setSaving(false);
  };

  return (
    <Sheet
      onClose={onClose}
      ariaLabel={t('metaDrawerTitle')}
      maxHeight="96svh"
      footer={
        <button type="button" onClick={handleSave} disabled={saving || !title.trim()} style={{ height: 60, border: 0, borderRadius: 30, background: '#0A7F72', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', opacity: saving || !title.trim() ? 0.6 : 1, width: '100%' }}>
          {saving ? 'Mentés…' : 'Mentés'}
        </button>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, color: '#0E1116' }}>{t('metaDrawerTitle')}</span>
        <button type="button" onClick={onClose} style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }} aria-label="Bezárás">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('metaNameLabel')}</span>
        <input style={FLD} value={title} onChange={e => setTitle(e.target.value)} placeholder={t('metaNamePlaceholder')} />
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('metaDateLabel')}</span>
          <input style={{ ...FLD, height: 52 }} type="date" value={date} onChange={e => setDate(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('metaClientLabel')}</span>
          {jobClient ? <ProjectClientField client={jobClient} style={{ ...FLD, height: 52 }} /> : !canSetClient ? <ClientOwnerOnly clientName={clients?.find(c => c.id === survey.client_id)?.name} /> : (
            <select style={{ ...FLD, height: 52, appearance: 'none' }} value={clientId} onChange={e => setClientId(e.target.value)}>
              <option value="">{t('metaNoClient')}</option>
              {(clients || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </label>
      </div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('metaLocationLabel')}</span>
        <input style={FLD} value={location} onChange={e => setLocation(e.target.value)} placeholder={t('metaLocationPlaceholder')} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('metaNotesLabel')}</span>
        <textarea style={{ ...FLD, height: 92, padding: '12px 16px', resize: 'none' }} value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('metaNotesPlaceholder')} />
      </label>
    </Sheet>
  );
}

function RoomCard({ entry, survey, isNewEntry, isOpen, onToggle, onMore, items = [], onAddItem, onEditItem, onDeleteItem, onDictate, onPromptSubmit, onPromptDone, onTemplate, enqueue, onAddMedia, surveyId, onMediaOpen, onSketchOpen, onAddSketch, drawings = [], itemCount = 0, pendingCount = 0, index = 1, dictateStatus = 'idle', dictateError = '', promptStatus = 'idle', promptError = '', isLoading = false }) {
  const tM = useTranslations('mobilePods');
  const tS = useTranslations('surveyDetail');
  const { allowed: canUseAI } = useFeatureGate('ai_prompts');
  const { allowed: canUseTemplates, upgradeTarget: templateUpgradeTarget } = useFeatureGate('templates_manual');
  const [templateUpgradeOpen, setTemplateUpgradeOpen] = useState(false);
  const { allowed: canUploadVideo, effectiveTier, inCollective } = useFeatureGate('video_upload');
  const [aiUpgradeOpen, setAiUpgradeOpen] = useState(false);
  const allMedia = entry.media || [];
  const photoImgCount = allMedia.filter(m => m.mime_type?.startsWith('image/')).length;
  // In a collective the owner's tier counts (checked by the API).
  const photoLimit    = PHOTOS_PER_SECTION[inCollective ? 'premium' : effectiveTier];
  const atPhotoLimit  = photoImgCount >= photoLimit;
  const photoInputRef  = useRef(null);
  const galleryRef     = useRef(null);
  const [showPicker,       setShowPicker]       = useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null);
  const [pendingDeleteIds,  setPendingDeleteIds]  = useState(new Set());
  const [promptOpen,        setPromptOpen]        = useState(false);
  const [promptText,        setPromptText]        = useState('');
  const [promptMicTrig,     setPromptMicTrig]     = useState(0);
  const [labourOnly,   setLabourOnly]   = useState(false);

  // Auto-close prompt sheet when generation finishes; reset product toggle for next request
  useEffect(() => {
    if (promptStatus === 'done') {
      setPromptOpen(false);
      setPromptText('');
      setLabourOnly(false);
      onPromptDone?.();
    }
  }, [promptStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const w = entry.width_m, l = entry.length_m, h = entry.height_m;
  const dimsLabel = w && l
    ? `${f(w)} m × ${f(l)} m${h ? ` · ${f(h)} m` : ''}`
    : null;

  const entryFloor     = entry.size_m2 || (w && l ? w * l : 0);
  const entryWallGross = (w && l && h) ? 2 * (w + l) * h : 0;
  const entryWin       = entry.window_count || 0;
  const entryDoor      = entry.door_count   || 0;
  const entryOpenings  = entryWin * WINDOW_M2 + entryDoor * DOOR_M2;
  const entryWallNet   = Math.max(0, entryWallGross - entryOpenings);
  const hasAreaData    = entryFloor > 0 || entryWallGross > 0;

  const GRAD_SEED = entry.id || '';
  const gradFor = (i) => PHOTO_GRADS[(GRAD_SEED.charCodeAt(i % GRAD_SEED.length) + i) % PHOTO_GRADS.length];

  return (
    <article style={{ borderRadius: 26, background: '#fff', overflow: 'hidden', boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.70), 0 3px 6px -2px rgba(0,0,0,0.30)', borderTop: isNewEntry && survey.status === 'reopened' ? '2px solid #F2B56B' : '0' }}>
      {isNewEntry && survey.status === 'reopened' && (
        <div style={{ padding: '6px 16px', background: '#FFF1E0', color: '#8A4200', fontSize: 12, fontWeight: 700 }}>
          {tM('newReopenedBadge')}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center' }}>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          style={{ flex: 1, minWidth: 0, minHeight: 84, boxSizing: 'border-box', padding: '12px 8px 12px 16px', border: 0, background: 'transparent', color: '#0E1116', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}
        >
          <span style={{ flexShrink: 0, width: 52, height: 52, borderRadius: 17, background: SURVEY_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, fontWeight: 700, fontFamily: "'Bricolage Grotesque', sans-serif" }}>
            {index}
          </span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span style={{ fontSize: 18, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.name}</span>
            {dimsLabel && <span style={{ fontSize: 14, fontWeight: 600, color: '#4A4F57' }}>{dimsLabel}</span>}
          </span>
        </button>
        <button
          type="button"
          onClick={onMore}
          aria-label={tM('roomMenuTitle')}
          style={{ flexShrink: 0, width: 48, height: 48, marginRight: 8, border: 0, borderRadius: 24, background: 'transparent', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M5 12h.01M12 12h.01M19 12h.01"/>
          </svg>
        </button>
      </div>

      <div className={`pod-anim${isOpen ? ' open' : ''}`}>
      <div>
        <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>

          {/* Items loading skeleton */}
          {isLoading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[72, 56, 80, 56].map((h, i) => (
                <div key={i} style={{ height: h, borderRadius: 14, background: '#F1F1F3', animation: `pulse 1.5s ease-in-out ${i * 100}ms infinite` }} />
              ))}
            </div>
          )}

          {/* Badges */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(entry.window_count > 0) && <Chip label={tM('roomWinBadge', { count: entry.window_count })} />}
            {(entry.door_count > 0)   && <Chip label={tM('roomDoorBadge', { count: entry.door_count })} />}
          </div>

          {/* Media: 2 columns — photos | drawings */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>

            {/* Photos col */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#5A5F68' }}>
                {tM('roomMediaPhotos')}{allMedia.length > 0 ? ` · ${allMedia.length}` : ''}
              </span>
              <button
                type="button"
                onClick={onMediaOpen}
                style={{ height: 76, borderRadius: 14, border: 0, padding: 0, overflow: 'hidden', cursor: 'pointer', display: 'grid', gridTemplateColumns: allMedia.length > 1 ? '1fr 1fr' : '1fr', gap: 2, background: '#F0EDE6' }}
              >
                {allMedia.length > 0 ? allMedia.slice(0, 2).map((item, i) => {
                  const isVideo = item.mime_type?.startsWith('video/') || !item.thumbnail_url;
                  const isLast  = i === 1 && allMedia.length > 2;
                  return (
                    <span key={item.id} style={{ position: 'relative', background: isVideo ? '#1A1D22' : `url(${item.thumbnail_url}) center/cover`, display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                      {isVideo && <svg width="16" height="16" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>}
                      {isLast && <span style={{ position: 'absolute', inset: 0, background: 'rgba(14,17,22,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff' }}>+{allMedia.length - 1}</span>}
                    </span>
                  );
                }) : (
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#B0ADA6' }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3"/></svg>
                  </span>
                )}
              </button>
              {(enqueue || onAddMedia) && (
                <button type="button"
                  onClick={() => onAddMedia ? onAddMedia() : (!atPhotoLimit && setShowPicker(true))}
                  disabled={!onAddMedia && atPhotoLimit}
                  style={{ height: 34, border: '1.5px dashed #C9C5BA', borderRadius: 10, background: 'transparent', color: (!onAddMedia && atPhotoLimit) ? '#A0A0A0' : '#5A5F68', fontSize: 12, fontWeight: 700, cursor: (!onAddMedia && atPhotoLimit) ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, opacity: (!onAddMedia && atPhotoLimit) ? 0.6 : 1 }}>
                  {!((!onAddMedia) && atPhotoLimit) && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>}
                  {(!onAddMedia && atPhotoLimit) ? tM('roomPhotoLimitBtn', { limit: photoLimit }) : tM('roomPhotoVideo')}
                </button>
              )}
              <input ref={photoInputRef} type="file" accept={canUploadVideo ? 'image/*,video/*' : 'image/*'} multiple capture="environment" style={{ display: 'none' }} onChange={e => {
                const raw = Array.from(e.target.files || []);
                e.target.value = '';
                if (raw.length && enqueue) enqueue(raw, { surveyId, entryId: entry.id, mediaType: 'photo' });
              }} />
              <input ref={galleryRef} type="file" accept={canUploadVideo ? 'image/*,video/*' : 'image/*'} multiple style={{ display: 'none' }} onChange={e => {
                const raw = Array.from(e.target.files || []);
                e.target.value = '';
                if (raw.length && enqueue) enqueue(raw, { surveyId, entryId: entry.id, mediaType: 'photo' });
              }} />
              <BottomSheet
                isOpen={showPicker}
                onClose={() => setShowPicker(false)}
                title={tM('roomPhotoVideo')}
                actions={[
                  { icon: ({ size, color }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>, label: tM('fromGallery'), onClick: () => galleryRef.current?.click() },
                  { icon: ({ size, color }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/></svg>, label: tM('takePhoto'), onClick: () => photoInputRef.current?.click() },
                ]}
              />
            </div>

            {/* Drawings col */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#5A5F68' }}>
                {tM('roomMediaSketches')}{drawings.length > 0 ? ` · ${drawings.length}` : ''}
              </span>
              <button
                type="button"
                onClick={onSketchOpen}
                style={{ height: 76, borderRadius: 14, border: 0, padding: 0, overflow: 'hidden', cursor: 'pointer', display: 'grid', gridTemplateColumns: drawings.length > 1 ? '1fr 1fr' : '1fr', gap: 2, background: '#F7F5EF' }}
              >
                {drawings.length > 0 ? drawings.slice(0, 2).map((d, i) => {
                  const isLast = i === 1 && drawings.length > 2;
                  return (
                    <span key={d.id} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', overflow: 'hidden' }}>
                      <span style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }} dangerouslySetInnerHTML={{ __html: d.svg_data?.replace(/<svg/, '<svg style="width:100%;height:100%;object-fit:contain;pointer-events:none"') || '' }} />
                      {isLast && <span style={{ position: 'absolute', inset: 0, background: 'rgba(14,17,22,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff' }}>+{drawings.length - 1}</span>}
                    </span>
                  );
                }) : (
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#B0ADA6' }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M12 19l7-7-3-3-7 7v3h3zM16 5l3 3"/></svg>
                  </span>
                )}
              </button>
              {onAddSketch && (
                <button type="button" onClick={onAddSketch} style={{ height: 34, border: '1.5px dashed #C9C5BA', borderRadius: 10, background: 'transparent', color: '#5A5F68', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                  {tM('propAddSketch')}
                </button>
              )}
            </div>

          </div>

          {/* Item count + action chips row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#5A5F68' }}>
                {tM('roomItemsBadge', { count: items.length })}
              </span>
              {pendingCount > 0 && (
                <span style={{ height: 20, padding: '0 7px', borderRadius: 10, background: '#FFF3CD', color: '#854D0E', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
                  {tM('roomPendingBadge', { count: pendingCount })}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={() => canUseAI ? setPromptOpen(true) : setAiUpgradeOpen(true)}
                style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 14, background: '#E2F3E8', color: '#14532D', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 1a4 4 0 014 4v6a4 4 0 01-8 0V5a4 4 0 014-4zM4.5 11.5A7.5 7.5 0 0012 19a7.5 7.5 0 007.5-7.5M12 19v4M8 23h8"/></svg>
                {tM('roomDictate')}
              </button>
              <button
                type="button"
                onClick={() => canUseTemplates ? onTemplate?.() : setTemplateUpgradeOpen(true)}
                style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 14, background: 'var(--m-offer-tint, #EDE7FB)', color: 'var(--m-offer-ink, #4A2796)', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M12 11v6M9 14h6"/></svg>
                {tM('roomUseTemplate')}
              </button>
              {templateUpgradeOpen && <UpgradePrompt target={templateUpgradeTarget || 'basic'} color="#0A7F72" isOpen={templateUpgradeOpen} onClose={() => setTemplateUpgradeOpen(false)} />}
            </div>
          </div>

          {/* Dictation status */}
          {dictateStatus !== 'idle' && (
            <div style={{ padding: '10px 14px', borderRadius: 16, display: 'flex', alignItems: 'center', gap: 8, background: dictateStatus === 'error' ? '#FDECEC' : dictateStatus === 'done' ? '#E7F4EC' : '#EDF7F6', border: `1px solid ${dictateStatus === 'error' ? '#FECACA' : dictateStatus === 'done' ? '#A7F3D0' : '#B2DFDB'}` }}>
              {(dictateStatus === 'filling' || dictateStatus === 'generating') && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={SURVEY_BG} strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, animation: 'spin 1s linear infinite' }}>
                  <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0" opacity=".25"/><path d="M21 12a9 9 0 00-9-9"/>
                </svg>
              )}
              {dictateStatus === 'done' && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#14532D" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                  <path d="M5 12l5 5 9-10"/>
                </svg>
              )}
              <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: dictateStatus === 'error' ? '#B71C1C' : dictateStatus === 'done' ? '#14532D' : '#0A5C53' }}>
                {dictateStatus === 'filling'    && tM('itemsListening')}
                {dictateStatus === 'generating' && tM('itemsAiWorking')}
                {dictateStatus === 'done'       && tM('itemsAiDone')}
                {dictateStatus === 'error'      && (dictateError || tM('itemsAiError'))}
              </span>
            </div>
          )}

          {/* Inline items list */}
          {items.length > 0 && (() => {
            const visibleItems  = items.filter(i => !pendingDeleteIds.has(i.id));
            const materialTotal = visibleItems.filter(i => i.entry_type === 'material').reduce((s, i) => s + (i.suggested_price_huf || 0), 0);
            const labourTotal   = visibleItems.filter(i => i.entry_type !== 'material').reduce((s, i) => s + (i.suggested_price_huf || 0), 0);
            const ICON_BG = { material:'#DBEAFE', labour:'#FEE2CC', equipment:'#E0F2FE', transport:'#F3E8FF', other:'#F1F5F9' };
            return (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {visibleItems.map(item => {
                    const bg = ITEM_TYPE_BG[item.entry_type] || ITEM_TYPE_BG.other;
                    const fg = ITEM_TYPE_FG[item.entry_type] || ITEM_TYPE_FG.other;
                    const iconBg = ICON_BG[item.entry_type] || '#F1F5F9';
                    const hasPrice = item.suggested_price_huf != null;
                    const hasUnitPrice = item.suggested_unit_price_huf != null && item.quantity != null;
                    return (
                      <SwipeToDismiss key={item.id} onDismiss={() => setConfirmDeleteItem(item)}>
                      <button
                        type="button"
                        onClick={() => onEditItem?.(item)}
                        style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', background: bg, border: 0, borderRadius: 14, cursor: 'pointer', textAlign: 'left', width: '100%', boxSizing: 'border-box', boxShadow: '0 2px 6px -2px rgba(0,0,0,0.07), 0 1px 2px rgba(0,0,0,0.04)' }}
                      >
                        {/* Main row */}
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                          <div style={{ width: 32, height: 32, borderRadius: 9, background: iconBg, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              {item.entry_type === 'material'
                                ? <><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></>
                                : item.entry_type === 'transport'
                                  ? <><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></>
                                  : <path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/>
                              }
                            </svg>
                          </div>
                          <div style={{ flex: 1, minWidth: 0, paddingTop: 1 }}>
                            <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', lineHeight: 1.3 }}>{item.description}</div>
                          </div>
                          <div style={{ flexShrink: 0, paddingTop: 1, fontSize: 14, fontWeight: 700, color: fg, whiteSpace: 'nowrap' }}>
                            {item.quantity != null ? Number(item.quantity).toLocaleString('hu-HU') : ''}
                            {item.unit ? ` ${item.unit}` : ''}
                          </div>
                        </div>
                        {/* Labour/equipment: simple price line */}
                        {item.entry_type !== 'material' && hasPrice && (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 40 }}>
                            <span style={{ fontSize: 11, fontWeight: 600, color: '#8A8F97' }}>
                              {hasUnitPrice ? `${Number(item.quantity).toLocaleString('hu-HU')} ${item.unit} × ${Math.round(item.suggested_unit_price_huf).toLocaleString('hu-HU')} Ft/${item.unit}` : ''}
                            </span>
                            <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116', whiteSpace: 'nowrap' }}>
                              {tM('itemPriceHuf', { amount: Math.round(item.suggested_price_huf).toLocaleString('hu-HU') })}
                            </span>
                          </div>
                        )}

                        {/* Material: product sub-card */}
                        {item.entry_type === 'material' && item.pricing_product_name && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 9px', background: '#fff', borderRadius: 9 }}>
                            <div style={{ width: 36, height: 36, borderRadius: 7, background: '#F1F1F3', flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              {item.pricing_product_image_url
                                ? <img src={item.pricing_product_image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                                : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C0BDB8" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M20 7H4a2 2 0 00-2 2v9a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z"/><path d="M16 3H8l-2 4h12z"/></svg>
                              }
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 12, color: '#5A5F68', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.pricing_product_name}</div>
                              {hasPrice && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                                  <span style={{ fontSize: 11, fontWeight: 700, color: fg }}>
                                    {hasUnitPrice ? `${Number(item.quantity).toLocaleString('hu-HU')} ${item.unit} × ${Math.round(item.suggested_unit_price_huf).toLocaleString('hu-HU')} Ft/${item.unit}` : ''}
                                  </span>
                                  <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116', flexShrink: 0 }}>
                                    {tM('itemPriceHuf', { amount: Math.round(item.suggested_price_huf).toLocaleString('hu-HU') })}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </button>
                      </SwipeToDismiss>
                    );
                  })}
                </div>
                {(materialTotal > 0 || labourTotal > 0) && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '10px 12px', borderRadius: 12, background: '#F7F5EF' }}>
                    {materialTotal > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68' }}>{tM('roomMaterialCostLabel')}</span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#0E1116' }}>
                          {tM('itemPriceHuf', { amount: Math.round(materialTotal).toLocaleString('hu-HU') })}
                        </span>
                      </div>
                    )}
                    {labourTotal > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68' }}>{tM('roomLabourCostLabel')}</span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#0E1116' }}>
                          {tM('itemPriceHuf', { amount: Math.round(labourTotal).toLocaleString('hu-HU') })}
                        </span>
                      </div>
                    )}
                    {materialTotal > 0 && labourTotal > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, paddingTop: 6, borderTop: '1px solid #E5E2DB' }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{tM('roomTotalCostLabel')}</span>
                        <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>
                          {tM('itemPriceHuf', { amount: Math.round(materialTotal + labourTotal).toLocaleString('hu-HU') })}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </>
            );
          })()}

          {/* Add item button */}
          {onAddItem && (
            <button
              type="button"
              onClick={onAddItem}
              style={{ width: '100%', height: 44, border: '1.5px dashed #C9C5BA', borderRadius: 14, background: 'transparent', color: '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
              {tM('roomAddItem')}
            </button>
          )}

          {/* Per-section area summary */}
          {hasAreaData && (
            <div style={{ padding: '10px 12px', borderRadius: 18, background: '#F7F6F2', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#5A5F68', marginBottom: 4 }}>
                {tS('areaSummaryHeader')}
              </span>
              {entryFloor > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, padding: '4px 0', borderTop: 'none', color: '#0E1116' }}>
                  <span>{tS('areaSummaryFloor')}</span>
                  <b>{f(entryFloor)} m²</b>
                </div>
              )}
              {entryWallGross > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, padding: '4px 0', borderTop: 'none', color: '#0E1116' }}>
                  <span>{tS('areaSummaryWallGross')}</span>
                  <b>{f(entryWallGross)} m²</b>
                </div>
              )}
              {(entryWin > 0 || entryDoor > 0) && entryWallGross > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, padding: '4px 0', borderTop: 'none', color: '#9B1C1C' }}>
                  <span>{tS('areaSummaryDeductions', { windowCount: entryWin, doorCount: entryDoor })}</span>
                  <b>−{f(entryOpenings)} m²</b>
                </div>
              )}
              {entryWallNet > 0 && (entryWin > 0 || entryDoor > 0) && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, padding: '4px 0', borderTop: 'none', color: '#0E1116' }}>
                  <span>{tS('areaSummaryWallNet')}</span>
                  <b>{f(entryWallNet)} m²</b>
                </div>
              )}
              <span style={{ fontSize: 11, fontWeight: 600, color: '#9B9690', marginTop: 2 }}>{tS('areaSummaryFootnote')}</span>
            </div>
          )}
        </div>
      </div>
      </div>

      {/* AI prompt Sheet — input mode */}
      <UpgradePrompt target="premium" color="#0A7F72" isOpen={aiUpgradeOpen} onClose={() => setAiUpgradeOpen(false)} />

      {promptOpen && promptStatus === 'idle' && (
        <Sheet
          onClose={() => { setPromptOpen(false); setPromptText(''); }}
          ariaLabel={items.length === 0 ? tM('roomDescribeWork') : tM('roomAddMore')}
          maxHeight="92svh"
          footer={
            <button
              type="button"
              disabled={!promptText.trim()}
              onClick={() => { if (!promptText.trim()) return; onPromptSubmit(promptText.trim(), labourOnly); }}
              style={{ width: '100%', height: 60, border: 0, borderRadius: 30, background: promptText.trim() ? SURVEY_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: promptText.trim() ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
              {tM('roomGenerateBtn')}
            </button>
          }
        >
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>
            {items.length === 0 ? tM('roomDescribeWork') : tM('roomAddMore')}
          </span>
          <span style={{ fontSize: 14, color: '#5A5F68', lineHeight: 1.5 }}>
            {items.length === 0 ? tM('roomDescribeWorkHint') : tM('roomAddMoreHint')}
          </span>
          <div style={{ position: 'relative' }}>
            <textarea
              autoFocus
              value={promptText}
              onChange={e => setPromptText(e.target.value)}
              placeholder={items.length === 0 ? tM('roomDescribeWorkPlaceholder') : tM('roomAddMorePlaceholder')}
              style={{ width: '100%', boxSizing: 'border-box', padding: '16px 64px 16px 18px', borderRadius: 18, border: 0, background: '#fff', fontSize: 16, fontWeight: 500, color: '#0E1116', lineHeight: 1.65, resize: 'none', outline: 'none', fontFamily: "'Plus Jakarta Sans', sans-serif", minHeight: 'calc(var(--vvh, 92svh) - 340px)', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 8px 16px -12px rgba(14,17,22,0.4)' }}
            />
            <button
              type="button"
              onClick={() => setPromptMicTrig(c => c + 1)}
              aria-label={tM('roomDictate')}
              style={{ position: 'absolute', right: 10, bottom: 10, width: 44, height: 44, border: 0, borderRadius: 22, background: SURVEY_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
            </button>
          </div>
          <AudioRecorder
            hideTriggerButton
            externalTrigger={promptMicTrig}
            onTranscript={text => setPromptText(prev => prev ? prev + ' ' + text : text)}
            onError={() => {}}
          />

          {/* Product pricing toggle */}
          <button
            type="button"
            onClick={() => setLabourOnly(p => !p)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left' }}
          >
            <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>
              {labourOnly ? tM('labourOnlyLabel') : tM('labourAndMaterialLabel')}
            </span>
            <div style={{ width: 48, height: 28, borderRadius: 14, background: labourOnly ? SURVEY_BG : '#D1D5DB', flexShrink: 0, position: 'relative', transition: 'background 0.2s' }}>
              <div style={{ position: 'absolute', top: 4, left: labourOnly ? 24 : 4, width: 20, height: 20, borderRadius: 10, background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' }} />
            </div>
          </button>
        </Sheet>
      )}

      {/* AI generating overlay — non-dismissable, same pattern as NewSurveyMobile */}
      {promptOpen && (promptStatus === 'filling' || promptStatus === 'generating' || promptStatus === 'error') && (
        <Sheet ariaLabel={tM('itemsAiWorking')} height="88svh" zIndex={300}>
          {promptStatus === 'error' ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, padding: '0 24px' }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#B71C1C', textAlign: 'center' }}>{tM('itemsAiError')}</span>
              <span style={{ fontSize: 14, color: '#5A5F68', textAlign: 'center' }}>{promptError}</span>
              <button type="button" onClick={() => { setPromptOpen(false); setPromptText(''); onPromptDone?.(); }} style={{ height: 48, padding: '0 24px', border: 0, borderRadius: 24, background: '#0E1116', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                {tM('itemsRetry')}
              </button>
            </div>
          ) : (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, padding: '0 24px' }}>
              <div style={{ position: 'relative', width: 100, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: `${SURVEY_BG}22`, animation: 'ai-ring 1.6s ease-in-out infinite' }} />
                <div style={{ width: 72, height: 72, borderRadius: '50%', background: SURVEY_BG, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 26, fontWeight: 700, color: '#0E1116', lineHeight: 1.1 }}>
                  {promptStatus === 'filling' ? tM('itemsListening') : tM('itemsAiWorking')}
                </span>
                <span style={{ fontSize: 15, fontWeight: 500, color: '#5A5F68', lineHeight: 1.5, maxWidth: 280 }}>
                  {tM('roomGeneratingHint')}
                </span>
              </div>
            </div>
          )}
          <style>{`@keyframes ai-ring { 0%,100%{transform:scale(1);opacity:.6} 50%{transform:scale(1.35);opacity:.15} }`}</style>
        </Sheet>
      )}

      {/* Delete confirmation sheet */}
      {confirmDeleteItem && (
        <Sheet
          onClose={() => setConfirmDeleteItem(null)}
          ariaLabel={tM('itemDeleteConfirmTitle')}
          footer={
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
              >
                {tM('itemDeleteConfirmCancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingDeleteIds(prev => new Set([...prev, confirmDeleteItem.id]));
                  onDeleteItem?.(confirmDeleteItem);
                  setConfirmDeleteItem(null);
                }}
                style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#B71C1C', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
              >
                {tM('itemDeleteConfirmBtn')}
              </button>
            </div>
          }
        >
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116', lineHeight: 1.2 }}>
            {tM('itemDeleteConfirmTitle')}
          </span>
          <span style={{ fontSize: 15, color: '#4A4F57', lineHeight: 1.5 }}>
            „{confirmDeleteItem.description}"
          </span>
        </Sheet>
      )}
    </article>
  );
}

function Chip({ label }) {
  return (
    <span style={{ height: 26, padding: '0 10px', borderRadius: 13, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', background: '#F0F0F2', color: '#2B3038' }}>
      {label}
    </span>
  );
}

// ── Property info sheet ───────────────────────────────────────────────────────

function PropInfoSheet({ survey, surveyId, canEdit, onSave, onClose }) {
  const t  = useTranslations('surveyDetail');
  const tc = useTranslations('common');

  const [plotSize,    setPlotSize]    = useState(() => survey.plot_size_m2       != null ? String(survey.plot_size_m2)       : '');
  const [gardenSize,  setGardenSize]  = useState(() => survey.garden_size_m2     != null ? String(survey.garden_size_m2)     : '');
  const [phases,      setPhases]      = useState(() => survey.electrical_phases  != null ? String(survey.electrical_phases)  : '');
  const [ampere,      setAmpere]      = useState(() => survey.electrical_ampere  != null ? String(survey.electrical_ampere)  : '');
  const [voltage,     setVoltage]     = useState(() => survey.electrical_voltage != null ? String(survey.electrical_voltage) : '');
  const [heatingType, setHeatingType] = useState(() => survey.heating_type       || '');
  const [propNotes,   setPropNotes]   = useState(() => survey.property_notes     || '');
  const [aiStatus,    setAiStatus]    = useState('idle');
  const [saving,      setSaving]      = useState(false);

  const valuesRef = useRef({});
  valuesRef.current = { plotSize, gardenSize, phases, ampere, voltage, heatingType, propNotes };

  const saveAll = useCallback(async (overrides = {}) => {
    const v = { ...valuesRef.current, ...overrides };
    setSaving(true);
    try {
      await onSave({
        plot_size_m2:       v.plotSize    ? Number(v.plotSize)    : null,
        garden_size_m2:     v.gardenSize  ? Number(v.gardenSize)  : null,
        electrical_phases:  v.phases      ? Number(v.phases)      : null,
        electrical_ampere:  v.ampere      ? Number(v.ampere)      : null,
        electrical_voltage: v.voltage     ? Number(v.voltage)     : null,
        heating_type:       v.heatingType.trim() || null,
        property_notes:     v.propNotes.trim()   || null,
      });
    } catch {}
    setSaving(false);
  }, [onSave]);

  const handleTranscript = useCallback(async (text) => {
    setAiStatus('filling');
    const overrides = {};
    try {
      const res = await fetch(`/api/surveys/${surveyId}/fill-property`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('propertyAiBannerError'));
      const f = data.fields;
      if (f.plot_size_m2    != null) { setPlotSize(String(f.plot_size_m2));     overrides.plotSize    = String(f.plot_size_m2); }
      if (f.garden_size_m2  != null) { setGardenSize(String(f.garden_size_m2)); overrides.gardenSize  = String(f.garden_size_m2); }
      if (f.electrical_phases != null) { setPhases(String(f.electrical_phases)); overrides.phases     = String(f.electrical_phases); }
      if (f.electrical_ampere != null) { setAmpere(String(f.electrical_ampere)); overrides.ampere     = String(f.electrical_ampere); }
      if (f.electrical_voltage != null) { setVoltage(String(f.electrical_voltage)); overrides.voltage = String(f.electrical_voltage); }
      if (f.heating_type)   { setHeatingType(f.heating_type);  overrides.heatingType = f.heating_type; }
      if (f.property_notes) {
        const merged = propNotes.trim() ? propNotes.trim() + '\n\n' + f.property_notes : f.property_notes;
        setPropNotes(merged); overrides.propNotes = merged;
      }
      setAiStatus('saving');
      await saveAll(overrides);
      setAiStatus('done');
      setTimeout(() => setAiStatus('idle'), 2500);
    } catch {
      setAiStatus('error');
      setTimeout(() => setAiStatus('idle'), 3000);
    }
  }, [surveyId, propNotes, t, saveAll]);

  const FLD = { height: 54, border: 0, borderRadius: 18, background: '#fff', padding: '0 14px', fontSize: 16, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 8px 16px -12px rgba(14,17,22,0.4)', width: '100%', boxSizing: 'border-box' };
  const LBL = { fontSize: 13, fontWeight: 700, color: '#0E1116', marginBottom: 4, display: 'block' };

  return (
    <Sheet
      onClose={onClose}
      ariaLabel={t('propertyTitle')}
      maxHeight="94svh"
      gap={14}
      footer={canEdit ? (
        <button
          type="button"
          onClick={() => saveAll().then(() => onClose())}
          disabled={saving || aiStatus === 'filling' || aiStatus === 'saving'}
          style={{ height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', opacity: saving || aiStatus === 'filling' || aiStatus === 'saving' ? 0.6 : 1, width: '100%' }}
        >
          {saving ? tc('saving') : tc('save')}
        </button>
      ) : undefined}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, color: '#0E1116' }}>{t('propertyTitle')}</span>
        <button type="button" onClick={onClose} style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }} aria-label={tc('close')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>

      {/* AI status banner */}
      {aiStatus !== 'idle' && (
        <div style={{ padding: '10px 14px', borderRadius: 16, background: aiStatus === 'error' ? '#FDECEC' : aiStatus === 'done' ? '#E6F4ED' : '#F7F5EF', color: aiStatus === 'error' ? '#B71C1C' : aiStatus === 'done' ? '#14532D' : '#5A5F68', fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
          {(aiStatus === 'filling' || aiStatus === 'saving') && (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }}>
              <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0" opacity=".25"/><path d="M21 12a9 9 0 00-9-9"/>
            </svg>
          )}
          {aiStatus === 'done' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
          {aiStatus === 'filling' && t('propertyAiBannerProcessing')}
          {aiStatus === 'saving'  && t('propertyAiBannerSaving')}
          {aiStatus === 'done'    && t('propertyAiBannerDone')}
          {aiStatus === 'error'   && t('propertyAiBannerError')}
        </div>
      )}

      {/* Dictation row — only for editors (owner/admin) */}
      {canEdit && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 20, background: '#F7F5EF' }}>
          <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: '#5A5F68', lineHeight: 1.4 }}>{t('propertyHint')}</span>
          <AudioRecorder
            disabled={aiStatus !== 'idle'}
            hasContent={!!propNotes.trim()}
            onTranscript={handleTranscript}
            onError={() => setAiStatus('idle')}
            hint={t('propertyHint')}
          />
        </div>
      )}

      {canEdit && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label>
              <span style={LBL}>{t('propertyPlotLabel')}</span>
              <input type="number" min="0" inputMode="decimal" style={FLD} value={plotSize} onChange={e => setPlotSize(e.target.value)} placeholder="800" />
            </label>
            <label>
              <span style={LBL}>{t('propertyGardenLabel')}</span>
              <input type="number" min="0" inputMode="decimal" style={FLD} value={gardenSize} onChange={e => setGardenSize(e.target.value)} placeholder="200" />
            </label>
            <label>
              <span style={LBL}>{t('propertyPhasesLabel')}</span>
              <select style={{ ...FLD, appearance: 'none' }} value={phases} onChange={e => setPhases(e.target.value)}>
                <option value="">–</option>
                <option value="1">{t('propertyPhase1')}</option>
                <option value="3">{t('propertyPhase3')}</option>
              </select>
            </label>
            <label>
              <span style={LBL}>{t('propertyAmpereLabel')}</span>
              <input type="number" min="0" inputMode="decimal" style={FLD} value={ampere} onChange={e => setAmpere(e.target.value)} placeholder="63" />
            </label>
            <label>
              <span style={LBL}>{t('propertyVoltageLabel')}</span>
              <input type="number" min="0" inputMode="decimal" style={FLD} value={voltage} onChange={e => setVoltage(e.target.value)} placeholder="230" />
            </label>
            <label>
              <span style={LBL}>{t('propertyHeatingTypeLabel')}</span>
              <input type="text" style={FLD} value={heatingType} onChange={e => setHeatingType(e.target.value)} />
            </label>
          </div>
          <label>
            <span style={LBL}>{t('propertyNotesLabel')}</span>
            <textarea style={{ ...FLD, height: 86, padding: '12px 14px', resize: 'none' }} value={propNotes} onChange={e => setPropNotes(e.target.value)} placeholder={t('propertyNotesPlaceholder')} />
          </label>
        </>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </Sheet>
  );
}

function SectionPod({ isOpen, onToggle, title, children }) {
  return (
    <div style={{ borderRadius: 26, background: 'rgba(255,255,255,0.09)', overflow: 'hidden' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        style={{ width: '100%', minHeight: 56, boxSizing: 'border-box', padding: '12px 16px', border: 0, background: 'transparent', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' }}
      >
        <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', flex: 1 }}>{title}</span>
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

function InfoPod({ isOpen, onToggle, title, headerRight, children }) {
  return (
    <div style={{ boxSizing: 'border-box', borderRadius: 26, background: '#fff', boxShadow: CARD_SHADOW, overflow: 'hidden' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        style={{ width: '100%', minHeight: 64, boxSizing: 'border-box', padding: '12px 16px', border: 0, background: 'transparent', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' }}
      >
        <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#5A5F68', flex: 1 }}>{title}</span>
        {headerRight && <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--m-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 160 }}>{headerRight}</span>}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5A5F68" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, transition: 'transform .2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
          <path d="M6 9l6 6 6-6"/>
        </svg>
      </button>
      <div className={`pod-anim${isOpen ? ' open' : ''}`}>
        <div>
          <div style={{ padding: '12px 16px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function SurveyDetailMobileInner() {
  const { id }  = useParams();
  const router  = useRouter();
  const t       = useTranslations('surveyDetail');
  const tM      = useTranslations('mobilePods');
  const tc      = useTranslations('common');
  const tD      = useTranslations('drawings');

  const {
    loading, dataReady, surveys, quotes, projects, clients, users, collectives,
    currentUser, cacheSurvey, deleteSurvey, updateSurvey,
    surveyMediaBySurvey, surveyEntriesBySurvey, surveyLayoutsBySurvey, surveyDrawingsBySurvey, surveyItemsBySurvey,
    fetchSurveyMedia, uploadSurveyMedia, deleteSurveyMedia,
    createSurveyEntry, updateSurveyEntry, deleteSurveyEntry,
    createSurveyDrawing, deleteSurveyDrawing,
    createSurveyItem, updateSurveyItem, deleteSurveyItem,
    generateSurveyEntryItems,
    isDemoMode, logout,
  } = useApp();

  const p = (path) => isDemoMode ? `/demo${path}` : path;

  const { allowed: canUploadVideoMain } = useFeatureGate('video_upload');

  const [detailLoading,  setDetailLoading]  = useState(true);
  const [sheet,          setSheet]          = useState(null);
  const [confirmOp,      setConfirmOp]      = useState(null);
  const [openRoomId,     setOpenRoomId]     = useState(null);
  const [itemSheet,      setItemSheet]      = useState(null); // null | { mode:'add', entryId } | { mode:'edit', item, entryId }
  const [templateSheet,  setTemplateSheet]  = useState(null); // null | { entryId }
  const [dictateEntryId,  setDictateEntryId]  = useState(null);
  const [dictateAudioTrig, setDictateAudioTrig] = useState(0);
  const [dictateAiStatus, setDictateAiStatus] = useState('idle'); // idle|filling|generating|done|error — for voice mic only
  const [dictateError,    setDictateError]    = useState('');
  const [promptStatus,    setPromptStatus]    = useState('idle'); // idle|generating|done|error — for prompt sheet
  const [promptError,     setPromptError]     = useState('');
  const dictateEntryIdRef = useRef(null);
  const [openSectionPods, setOpenSectionPods] = useState({ general: false, sections: true, costs: false, transcripts: false });
  const toggleSectionPod = (key) => setOpenSectionPods(p => ({ general: false, sections: false, costs: false, transcripts: false, [key]: !p[key] }));
  const [transcriptSheet, setTranscriptSheet] = useState(null); // { index, text }
  const [openPods,        setOpenPods]        = useState({ property: false, linked: true });
  const togglePod = (key) => setOpenPods(p => ({ ...p, [key]: !p[key] }));
  const [activeRoomId,   setActiveRoomId]   = useState(null);
  const [activeRoomName, setActiveRoomName] = useState('');
  const [statusSaving,   setStatusSaving]   = useState(false);
  const [directSurvey,   setDirectSurvey]   = useState(null);
  const [directFetching, setDirectFetching] = useState(false);
  const [appSheet,       setAppSheet]       = useState(null);
  const [analyzeSheet,    setAnalyzeSheet]    = useState(false);
  const [editRoomEntry,   setEditRoomEntry]   = useState(null); // entry object to edit in sheet
  const [showSketch,          setShowSketch]          = useState(false);
  useScrollLock(showSketch);
  const [sketchSaving,        setSketchSaving]        = useState(false);
  const [sketchDirty,         setSketchDirty]         = useState(false);
  const [sketchDiscardConfirm,setSketchDiscardConfirm]= useState(false);
  const [previewImg,      setPreviewImg]      = useState(null);  // URL to preview (image or video)
  const [previewIsVideo,  setPreviewIsVideo]  = useState(false);
  const [roomMediaSheet,  setRoomMediaSheet]  = useState(null);  // entry ID whose media sheet is open
  const [roomSketchSheet, setRoomSketchSheet] = useState(null);  // entry ID whose sketch sheet is open
  const [sketchEntryId,   setSketchEntryId]   = useState(null);  // null = survey-level, entryId = section-level
  const roomMediaInputRef  = useRef(null);
  const roomGalleryRef     = useRef(null);
  const [showRoomMediaPicker, setShowRoomMediaPicker] = useState(false);
  const [previewSketch,   setPreviewSketch]   = useState(null);  // drawing object to preview (read-only)
  const [editingSketch,   setEditingSketch]   = useState(null);  // drawing object being edited
  const [alertMsg,        setAlertMsg]        = useState('');
  const online = useOnline();

  // Upload queue lightweight stub — full queue used in desktop page
  const enqueueRef = useRef(null);
  const enqueue = useCallback((files, meta) => {
    if (uploadSurveyMedia) {
      uploadSurveyMedia(meta.surveyId, files, { entryId: meta.entryId, mediaType: meta.mediaType }).catch(() => {});
    }
  }, [uploadSurveyMedia]);

  const fetchSurveyMediaRef = useRef(fetchSurveyMedia);
  fetchSurveyMediaRef.current = fetchSurveyMedia;
  const drawingPadRef   = useRef(null);
  const cacheSurveyRef  = useRef(cacheSurvey);
  cacheSurveyRef.current = cacheSurvey;
  const scrollRef       = useRef(null);
  const [compactBar,    setCompactBar] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => setCompactBar(el.scrollTop > 80);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!dataReady) return;
    fetchSurveyMediaRef.current(id).catch(() => {}).finally(() => setDetailLoading(false));
  }, [id, dataReady]);

  useEffect(() => {
    if (!dataReady) return;
    if (surveys.find(s => s.id === id)) return;
    setDirectFetching(true);
    fetch(`/api/surveys/${id}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.survey) { setDirectSurvey(d.survey); cacheSurveyRef.current(d.survey); } })
      .catch(() => {})
      .finally(() => setDirectFetching(false));
  // surveys intentionally omitted — we only want to fetch once when id/dataReady change
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, dataReady]);

  // Re-fetch media when AnalyzeLayoutSheet closes so the layout card updates
  useEffect(() => {
    if (!analyzeSheet && dataReady) {
      fetchSurveyMediaRef.current(id).catch(() => {});
    }
  }, [analyzeSheet, dataReady, id]);

  const closeSheet = useCallback(() => { setSheet(null); setConfirmOp(null); }, []);

  useEffect(() => { dictateEntryIdRef.current = dictateEntryId; }, [dictateEntryId]);

  const { handleError: handleReadOnly, handleResponse, guardReadOnly: _guard, openUpgrade, openContactOwner } = useReadOnlyUpgrade();
  const transfer = useDocumentTransfer({ documentType: 'survey', doc: surveys.find(s => s.id === id) || directSurvey, onUpgrade: openUpgrade });

  if (loading || !dataReady || directFetching) return (
    <div className="pod-screen-dark m-screen-2 m-scroll" style={{ background: SURVEY_DEEP }}>
      <div style={{ height: 200, background: SURVEY_BG, borderRadius: '0 0 32px 32px', opacity: 0.7, animation: 'pulse 1.5s ease-in-out infinite' }} />
      <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {[120, 80, 180, 80].map((h, i) => (
          <div key={i} style={{ height: h, borderRadius: 26, background: 'rgba(255,255,255,0.09)', animation: 'pulse 1.5s ease-in-out infinite', animationDelay: `${i * 100}ms` }} />
        ))}
      </div>
    </div>
  );

  const survey = surveys.find(s => s.id === id) || directSurvey;
  if (!survey) {
    return (
      <div className='m-screen-2 m-scroll' style={{ padding: '2rem 1rem', textAlign: 'center', color: '#fff', background: SURVEY_DEEP }}>
        <p style={{ marginBottom: '1rem' }}>{t('loading')}</p>
        <button type="button" onClick={() => router.push(p('/felmeres'))} style={{ border: 0, borderRadius: 24, background: '#fff', color: '#0E1116', padding: '12px 24px', fontWeight: 700, cursor: 'pointer' }}>
          {tc('back')}
        </button>
      </div>
    );
  }

  const client           = clients.find(c => c.id === survey.client_id);
  const entries          = surveyEntriesBySurvey[id]  || [];
  const layouts          = surveyLayoutsBySurvey[id]  || [];
  const drawings         = surveyDrawingsBySurvey[id] || [];
  const surveyItems      = surveyItemsBySurvey[id]    || [];
  const myCollectiveRole = collectives?.find(c => c.collective_id === survey.collective_id)?.role;
  const isKollektivOwner = myCollectiveRole === 'owner';
  const isOwner          = survey.owner_id === currentUser?.id || survey.created_by === currentUser?.id;
  const isDocLocked      = !!survey.locked_reason;
  const isReadOnly       = !!survey.is_read_only;
  const isCollectiveFrozen = !!survey?.collective_id && collectives?.find(c => c.collective_id === survey.collective_id)?.status === 'frozen';
  const guardReadOnly = (flag = isReadOnly || isCollectiveFrozen) => {
    if (!flag) return false;
    if (isCollectiveFrozen) { openContactOwner(); } else { openUpgrade(); }
    return true;
  };
  const canAdd           = !isDocLocked && !isReadOnly && !isCollectiveFrozen && (isOwner || !!myCollectiveRole);
  const canEditMeta      = !isDocLocked && !isReadOnly && !isCollectiveFrozen && (isKollektivOwner || isOwner);
  // show-but-block: visibility gates on ownership only; guardReadOnly() handles the click
  const showOwnerActions = (isOwner || isKollektivOwner) && !isDocLocked;
  const showMemberActions = (isOwner || !!myCollectiveRole) && !isDocLocked;

  const workspaceCol  = collectives?.find(c => c.collective_id === survey.collective_id);
  const workspaceName = workspaceCol ? workspaceCol.name : tM('personal');

  const linkedQuote   = quotes.find(q => q.survey_id === id);
  const linkedProject = projects.find(p => p.survey_id === id);
  // One offer per project: with one already there (or linked to this survey) the button is not shown
  const canQuote = (isOwner || isKollektivOwner) && !isDocLocked && !isReadOnly && !isCollectiveFrozen
    && !linkedQuote && !linkedProject && !(survey.job_id && quotes.some(q => q.job_id === survey.job_id && !q.deleted_at));
  const createQuoteFromSurvey = () => router.push(p(newDocumentPath('quote', {
    title: survey.title, jobId: survey.job_id, collectiveId: survey.collective_id,
    clientId: survey.client_id, surveyId: survey.id, preCheckId: survey.pre_check_id,
  })));


  // ── Handlers ────────────────────────────────────────────────────────────────

  const handleStatusChange = async (newStatus) => {
    if (guardReadOnly()) return;
    if (statusSaving) return;
    setStatusSaving(true);
    try {
      const body = { status: newStatus };
      if (newStatus === 'reopened') body.reopened_at = new Date().toISOString();
      if (newStatus === 'done')     body.done_at     = new Date().toISOString();
      const res = await fetch(`/api/surveys/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) { const { absorbed, error } = await handleResponse(res); if (!absorbed) setAlertMsg(error || t('statusSaveError')); }
      else await updateSurvey?.(id, body);
    } catch { setAlertMsg(t('statusSaveError')); }
    setStatusSaving(false);
  };

  const handleArchive = async () => {
    if (guardReadOnly()) return;
    const val = survey.archived_at ? null : new Date().toISOString();
    try {
      const res = await fetch(`/api/surveys/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ archived_at: val }) });
      if (!res.ok) { const { absorbed, error } = await handleResponse(res); if (!absorbed) setAlertMsg(error || t('statusSaveError')); }
      else await updateSurvey?.(id, { archived_at: val });
    } catch { setAlertMsg(t('statusSaveError')); }
  };

  const handleDelete = async () => {
    try {
      await deleteSurvey(id);
      router.push(p('/felmeres'));
    } catch {}
  };

  const handleSaveItem = async (fields) => {
    if (!itemSheet) return;
    if (itemSheet.mode === 'edit') {
      await updateSurveyItem(id, itemSheet.item.id, fields);
    } else {
      await createSurveyItem(id, { entry_id: itemSheet.entryId, ...fields, source: 'manual', is_confirmed: true });
    }
  };

  const handleDeleteItem = async () => {
    if (itemSheet?.mode === 'edit') await deleteSurveyItem(id, itemSheet.item.id);
  };

  const handleRoomTranscript = async (text, directEntryId, labourOnly = false) => {
    const entryId     = directEntryId || dictateEntryIdRef.current;
    const fromSheet   = !!directEntryId; // true = typed in sheet, false = voice mic
    if (!entryId) return;

    const setStatus = fromSheet ? setPromptStatus : setDictateAiStatus;
    const setErr    = fromSheet ? setPromptError  : setDictateError;

    setStatus('filling');
    setErr('');

    // Save raw transcript to entry.voice_notes (fire-and-forget)
    const curEntry0 = (surveyEntriesBySurvey[id] || []).find(e => e.id === entryId);
    const existingNotes = curEntry0?.voice_notes || [];
    const newNote = { id: crypto.randomUUID(), text, created_at: new Date().toISOString() };
    updateSurveyEntry(id, entryId, { voice_notes: [...existingNotes, newNote] }).catch(() => {});

    let description = text;
    const extraFields = {};
    try {
      const res = await fetch(`/api/surveys/${id}/entries/${entryId}/fill-entry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: text }),
      });
      if (res.ok) {
        const data = await res.json();
        const f = data.fields || {};
        if (f.width_m      != null) extraFields.width_m      = f.width_m;
        if (f.length_m     != null) extraFields.length_m     = f.length_m;
        if (f.height_m     != null) extraFields.height_m     = f.height_m;
        if (f.size_m2      != null) extraFields.size_m2      = f.size_m2;
        if (f.window_count != null) extraFields.window_count = f.window_count;
        if (f.door_count   != null) extraFields.door_count   = f.door_count;
        if (f.description)           description = f.description;
      }
    } catch {}

    setStatus('generating');
    try {
      if (Object.keys(extraFields).length > 0) {
        await updateSurveyEntry(id, entryId, extraFields);
      }
      await generateSurveyEntryItems(id, entryId, { deltaPrompt: description, labourOnly });
      // Re-sync all survey state from DB so items are guaranteed in React state when the overlay closes.
      await fetchSurveyMedia(id).catch(() => {});
      setStatus('done');
      setOpenRoomId(entryId);
      setTimeout(() => {
        setStatus('idle');
      }, 1500);
    } catch (e) {
      setErr(e.message || tM('itemsAiError'));
      setStatus('error');
    }
  };

  const handleApplyTemplate = async (templateEntries, mode) => {
    if (!templateSheet?.entryId) return;
    if (mode === 'replace') {
      const existing = surveyItems.filter(it => it.entry_id === templateSheet.entryId && it.is_confirmed);
      await Promise.allSettled(existing.map(it => deleteSurveyItem(id, it.id).catch(() => {})));
    }
    await Promise.allSettled(
      templateEntries.map(e => createSurveyItem(id, {
        entry_id: templateSheet.entryId,
        description: e.name,
        entry_type: e.entry_type,
        quantity: e.qty_rate || null,
        unit: e.unit || null,
        suggested_unit_price_huf: e.suggested_price_huf ?? null,
        suggested_price_huf: (e.qty_rate && e.suggested_price_huf) ? Math.round(e.qty_rate * e.suggested_price_huf) : (e.suggested_price_huf ?? null),
        source: 'manual',
        is_confirmed: true,
        from_template: true,
      }).catch(() => {}))
    );
  };

  const handleAddRoom = async (fields) => {
    if (guardReadOnly()) return;
    await createSurveyEntry(id, fields);
  };

  const handleMetaSave = async (fields) => {
    if (guardReadOnly()) return;
    await fetch(`/api/surveys/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields) });
    await updateSurvey?.(id, fields);
  };

  const handlePropSave = async (fields) => {
    if (guardReadOnly()) return;
    await fetch(`/api/surveys/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields) });
    await updateSurvey?.(id, fields);
  };

  // ── Sheet definitions ────────────────────────────────────────────────────────

  const isDone     = survey.status === 'done';
  const isArchived = !!survey.archived_at;

  const surveyMenuItems = [
    showOwnerActions && {
      icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 3l5 5L9 20H4v-5z"/></svg>,
      label: t('ctxEditMeta'), onClick: () => { if (guardReadOnly()) return; closeSheet(); setSheet('meta'); },
    },
    showOwnerActions && isDone
      ? { icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4v6h6M20 20v-6h-6M20 10a8 8 0 00-14-3M4 14a8 8 0 0014 3"/></svg>, label: t('ctxReopen'), onClick: () => { if (guardReadOnly()) return; closeSheet(); setConfirmOp('reopen'); setSheet('confirm'); } }
      : showOwnerActions && { icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10M3 12a9 9 0 1018 0 9 9 0 10-18 0"/></svg>, label: t('ctxClose'), onClick: () => { if (guardReadOnly()) return; closeSheet(); setConfirmOp('close'); setSheet('confirm'); } },
    showOwnerActions && {
      icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M9 12a3 3 0 106 0 3 3 0 10-6 0"/></svg>,
      label: isArchived ? t('ctxRestore') : t('ctxInactivate'),
      onClick: () => { if (guardReadOnly()) return; closeSheet(); setConfirmOp('archive'); setSheet('confirm'); },
    },
    transfer.action && {
      icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={transfer.action.type === 'revoke' ? 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3' : 'M7 17L17 7M9 7h8v8'} /></svg>,
      label: transfer.action.label, onClick: () => { closeSheet(); transfer.action.run(); },
    },
    showOwnerActions && !survey.is_seed && {
      icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>,
      label: t('deleteBtn'), onClick: () => { closeSheet(); setConfirmOp('delete'); setSheet('confirm'); },
      danger: true,
    },
  ].filter(Boolean);

  const roomMenuItems = [
    { icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>, label: tM('roomAddItem'), onClick: () => { if (guardReadOnly()) return; closeSheet(); if (activeRoomId) setItemSheet({ mode: 'add', entryId: activeRoomId }); } },
    { icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 012-2h12a2 2 0 012 2v2M4 8h16v12H4zM9 12h6"/></svg>, label: tM('roomDimsBtn'), onClick: () => { if (guardReadOnly()) return; closeSheet(); if (activeRoomId) setEditRoomEntry(entries.find(e => e.id === activeRoomId) || null); } },
    { icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 3l5 5L9 20H4v-5z"/></svg>, label: tM('roomEditAction'), onClick: () => { if (guardReadOnly()) return; closeSheet(); if (activeRoomId) setEditRoomEntry(entries.find(e => e.id === activeRoomId) || null); } },
    { icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>, label: tM('roomDeleteAction'), onClick: async () => { closeSheet(); if (activeRoomId) { try { await deleteSurveyEntry(id, activeRoomId); } catch { /* ignore */ } } }, danger: true },
  ];

  const CONFIRMS = {
    close:   { title: t('confirmTitle'), msg: t('confirmCloseMsg'),  btn: t('closeSurveyBtn'),  bg: SURVEY_BG,  onConfirm: () => { handleStatusChange('done');     closeSheet(); } },
    reopen:  { title: t('confirmTitle'), msg: t('confirmReopenMsg'), btn: t('reopenBtn'), bg: '#0E1116',  onConfirm: () => { handleStatusChange('reopened'); closeSheet(); } },
    archive: { title: isArchived ? t('archiveRestoreTitle') : t('archiveInactivateTitle'), msg: isArchived ? t('archiveRestoreMsg') : t('archiveInactivateMsg'), btn: isArchived ? t('archiveRestoreConfirm') : t('deactivateSurveyBtn'), bg: SURVEY_BG, onConfirm: () => { handleArchive(); closeSheet(); } },
    delete:  { title: t('confirmTitle'), msg: t('deleteSurveyConfirm', { title: survey.title, detail: '' }), btn: t('deleteBtn'), bg: '#B71C1C', onConfirm: () => { handleDelete(); closeSheet(); } },
  };

  const anySheet = !!(sheet || appSheet || analyzeSheet || editRoomEntry || roomSketchSheet || itemSheet || templateSheet);

  const contextPill = workspaceName;

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="pod-screen-dark m-screen-2" style={{ background: SURVEY_DEEP, color: '#fff' }}>

      {/* Compact sticky header — slides in after scrolling past the full header */}
      <div style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 28, background: SURVEY_BG, padding: '10px 16px', paddingTop: 'max(10px, env(safe-area-inset-top))', display: 'flex', alignItems: 'center', gap: 10, borderRadius: '0 0 22px 22px', boxShadow: '0 4px 20px rgba(0,0,0,0.3)', transform: compactBar && !sheet ? 'translateY(0)' : 'translateY(-110%)', transition: 'transform 0.22s cubic-bezier(0.4,0,0.2,1)', pointerEvents: compactBar && !sheet ? 'auto' : 'none' }}>
        <button type="button" aria-label={tc('back')} onClick={() => router.push(p('/felmeres'))} style={{ flexShrink: 0, width: 40, height: 40, border: 0, borderRadius: 20, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
        </button>
        <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{survey?.title}</span>
        {showOwnerActions && (
          <button type="button" aria-label={tM('surveyCtxTitle')} onClick={() => setSheet('menu')} style={{ flexShrink: 0, width: 40, height: 40, border: 0, borderRadius: 20, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>
          </button>
        )}
      </div>

      {/* Scroll container */}
      <div ref={scrollRef} className="m-scroll" style={{ boxSizing: 'border-box', paddingBottom: 'calc(env(safe-area-inset-bottom) + 190px)', background: SURVEY_DEEP }}>

        {/* Offline banner */}
        {!online && (
          <div style={{ position: 'sticky', top: 0, zIndex: 15, margin: '0 0 0', padding: '10px 16px', background: '#FFF1E0', display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A4200" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}>
              <path d="M1 1l22 22M16.72 11.06A10.94 10.94 0 0119 12.55M5 12.55a10.94 10.94 0 015.17-2.39M10.71 5.05A16 16 0 0122.56 9M1.42 9a15.91 15.91 0 014.7-2.88M8.53 16.11a6 6 0 016.95 0M12 20h.01"/>
            </svg>
            <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#8A4200' }}>{tM('offlineMsg')}</span>
          </div>
        )}

        {/* Alert banner */}
        {alertMsg && (
          <div style={{ position: 'sticky', top: 0, zIndex: 15, margin: '0 0 0', padding: '10px 16px', background: '#FDECEC', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#B71C1C' }}>{alertMsg}</span>
            <button type="button" onClick={() => setAlertMsg('')} style={{ width: 32, height: 32, border: 0, borderRadius: 16, background: 'rgba(183,28,28,0.1)', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </div>
        )}

        {/* ── Header ── */}
        <header style={{ position: 'relative', overflow: 'hidden', background: SURVEY_BG, borderRadius: '0 0 32px 32px', boxSizing: 'border-box', padding: 'max(18px, env(safe-area-inset-top)) 16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.10)', pointerEvents: 'none' }} />

          {/* Top row */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button type="button" onClick={() => router.push(p('/felmeres'))} aria-label={tc('back')} style={{ width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
            </button>

            <span style={{ height: 36, padding: '0 14px', borderRadius: 18, fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.18)', color: '#fff', maxWidth: '55%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: '#fff', flexShrink: 0 }} aria-hidden="true" />
              {contextPill}
            </span>

            {showOwnerActions && (
              <button type="button" onClick={() => setSheet('menu')} aria-label={tM('surveyCtxTitle')} style={{ width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>
              </button>
            )}
          </div>

          {/* Kicker */}
          <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' }}>
            {tM('surveyDetailKicker')}
          </span>

          {/* Title */}
          <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {survey.title}
          </h1>

          {/* Client · location + status badge bottom-right */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
            {(client?.name || survey.location) ? (
              <span style={{ fontSize: 15, fontWeight: 600, color: 'rgba(255,255,255,0.92)' }}>
                {[client?.name, survey.location].filter(Boolean).join(' · ')}
              </span>
            ) : <span />}
            <StatusBadge status={survey.status} archived={survey.archived_at} t={t} />
          </div>

        </header>

        {/* ── Body ── */}
        <div style={{ padding: '12px 12px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>

          {/* Read-only banner (subscription downgrade) */}
          {isReadOnly && <ReadOnlyBanner />}
          {isCollectiveFrozen && !isReadOnly && <MobileWorkspaceFrozenBanner isOwner={isKollektivOwner || isOwner} />}

          {/* Contributor note — collective workspace, non-owner */}
          {!!survey.collective_id && !isOwner && !isKollektivOwner && (
            <div style={{ boxSizing: 'border-box', padding: '12px 16px', borderRadius: 22, background: 'var(--m-survey-tint, #D1EDE9)', color: '#0A5C53', display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }}><path d="M8 8a4 4 0 108 0 4 4 0 10-8 0M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>
              <span>{t('contributorNote')}</span>
            </div>
          )}

          {/* Locked banner */}
          {isDocLocked && (
            <div style={{ boxSizing: 'border-box', padding: '14px 16px', borderRadius: 22, background: '#FDECEC', color: '#9B1C1C', display: 'flex', alignItems: 'center', gap: 12 }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                <path d="M5 11h14v10H5zM8 11V8a4 4 0 018 0v3"/>
              </svg>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>{t('readOnly')}</span>
              <button type="button" onClick={() => setSheet('locked')} style={{ height: 44, padding: '0 14px', border: 0, borderRadius: 22, background: '#fff', color: '#9B1C1C', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                {t('myOptions')}
              </button>
            </div>
          )}

          {/* ── Pod 1: General Data ── */}
          <SectionPod
            isOpen={openSectionPods.general}
            onToggle={() => toggleSectionPod('general')}
            title={t('generalDataPod')}
          >
            {/* Floor plans + Sketches */}
            {(() => {
              const surveyDrawings = drawings.filter(d => !d.entry_id);
              return (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <section style={{ padding: 14, borderRadius: 26, background: '#fff', color: '#0E1116', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: CARD_SHADOW }}>
                    <span style={{ fontSize: 16, fontWeight: 700 }}>{tM('propFloorPlansCard', { count: layouts.length })}</span>
                    {layouts.length > 0 ? (
                      <button type="button" onClick={() => setSheet('layouts')} style={{ padding: 0, border: 0, borderRadius: 16, overflow: 'hidden', cursor: 'pointer', display: 'grid', gridTemplateColumns: layouts.length > 1 ? '1fr 1fr' : '1fr', gap: 2, height: 76 }}>
                        {layouts.slice(0, 2).map((item) => (
                          <span key={item.id} style={{ background: `url(${item.thumbnail_url || item.drive_view_url}) center/cover`, display: 'block', height: '100%' }} />
                        ))}
                      </button>
                    ) : (
                      <div style={{ height: 76, borderRadius: 16, background: 'linear-gradient(135deg,#EDEAE0,#D9D4C6)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#5A5F68' }}>
                        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 4h16v16H4zM4 11h8M12 4v9M12 16h8"/></svg>
                      </div>
                    )}
                    <button type="button" onClick={() => { if (guardReadOnly()) return; setAnalyzeSheet(true); }} style={{ minHeight: 48, border: 0, borderRadius: 24, background: '#0E1116', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                      {t('addLayout')}
                    </button>
                  </section>
                  <section style={{ padding: 14, borderRadius: 26, background: '#fff', color: '#0E1116', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: CARD_SHADOW }}>
                    <span style={{ fontSize: 16, fontWeight: 700 }}>{tM('propSketchesCard', { count: surveyDrawings.length })}</span>
                    {surveyDrawings.length > 0 ? (
                      <button type="button" onClick={() => setSheet('sketches')} style={{ padding: 0, border: 0, borderRadius: 16, overflow: 'hidden', cursor: 'pointer', display: 'grid', gridTemplateColumns: surveyDrawings.length > 1 ? '1fr 1fr' : '1fr', gap: 2, height: 76, background: '#F7F5EF' }}>
                        {surveyDrawings.slice(0, 2).map(d => (
                          <span key={d.id} style={{ display: 'flex', height: '100%', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
                            dangerouslySetInnerHTML={{ __html: d.svg_data?.replace(/<svg/, '<svg style="width:100%;height:100%;object-fit:contain"') || '' }}
                          />
                        ))}
                      </button>
                    ) : (
                      <div style={{ height: 76, borderRadius: 16, background: '#F7F5EF', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#5A5F68' }}>
                        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 3l5 5L9 20H4v-5z"/></svg>
                      </div>
                    )}
                    {showOwnerActions && (
                      <button type="button" onClick={() => { if (guardReadOnly()) return; setSketchEntryId(null); setShowSketch(true); }} style={{ minHeight: 48, border: 0, borderRadius: 24, background: '#F1F1F3', color: '#0E1116', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                        {tM('propAddSketch')}
                      </button>
                    )}
                  </section>
                </div>
              );
            })()}

            {/* Property InfoPod */}
            {(() => {
              const hasPropData = survey.plot_size_m2 != null || survey.garden_size_m2 != null || survey.electrical_phases != null || survey.heating_type || survey.property_notes;
              const CHIP = { padding: '3px 10px', borderRadius: 12, background: '#F0F0F2', color: '#2B3038', fontSize: 12, fontWeight: 700 };
              return (
                <InfoPod
                  isOpen={openPods.property}
                  onToggle={() => togglePod('property')}
                  title={t('propertyTitle')}
                  headerRight={!hasPropData ? t('propertyNoData') : null}
                >
                  {hasPropData ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {survey.plot_size_m2    != null && <span style={CHIP}>{t('propertyPillPlot', { value: survey.plot_size_m2 })}</span>}
                      {survey.garden_size_m2  != null && <span style={CHIP}>{t('propertyPillGarden', { value: survey.garden_size_m2 })}</span>}
                      {survey.electrical_phases       && <span style={CHIP}>{survey.electrical_phases}F{survey.electrical_ampere ? ` / ${survey.electrical_ampere}A` : ''}</span>}
                      {survey.heating_type            && <span style={CHIP}>{survey.heating_type}</span>}
                      {survey.property_notes          && <span style={{ ...CHIP, background: 'transparent', padding: '3px 0', color: '#5A5F68', fontWeight: 600, fontStyle: 'italic', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{survey.property_notes}</span>}
                    </div>
                  ) : (
                    <span style={{ fontSize: 14, fontWeight: 600, color: '#B0ADA6', fontStyle: 'italic' }}>{t('propertyNoData')}</span>
                  )}
                  {showOwnerActions && (
                    <button type="button" onClick={() => { if (guardReadOnly()) return; setSheet('property'); }}
                      style={{ width: '100%', height: 52, border: 0, borderRadius: 26, background: SURVEY_BG, color: '#fff', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 3l5 5L9 20H4v-5z"/></svg>
                      {t('propertyTitle')}
                    </button>
                  )}
                </InfoPod>
              );
            })()}
          </SectionPod>

          {/* ── Pod 2: Cost estimate ── */}
          {(() => {
            const labourTotal   = Math.max(0, surveyItems.filter(i => i.entry_type !== 'material').reduce((s, i) => s + (i.suggested_price_huf || 0), 0));
            const materialTotal = Math.max(0, surveyItems.filter(i => i.entry_type === 'material').reduce((s, i) => s + (i.suggested_price_huf || 0), 0));
            const fmt = (n) => Math.round(n).toLocaleString('hu-HU');
            return (
              <SectionPod
                isOpen={openSectionPods.costs}
                onToggle={() => toggleSectionPod('costs')}
                title={tM('costPodTitle')}
              >
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '14px 14px 12px', borderRadius: 20, background: '#fff', boxShadow: CARD_SHADOW }}>
                    <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 12, background: '#FEE2CC', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C2410C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#5A5F68', marginTop: 2 }}>{tM('costLabourLabel')}</span>
                    <span style={{ fontSize: 18, fontWeight: 800, color: labourTotal > 0 ? '#C2410C' : '#B0ABA4', fontFamily: "'Bricolage Grotesque', sans-serif", lineHeight: 1.1 }}>{tM('itemPriceHuf', { amount: fmt(labourTotal) })}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '14px 14px 12px', borderRadius: 20, background: '#fff', boxShadow: CARD_SHADOW }}>
                    <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 12, background: '#DBEAFE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7H4a2 2 0 00-2 2v6a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z"/><path d="M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16"/></svg>
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#5A5F68', marginTop: 2 }}>{tM('costMaterialLabel')}</span>
                    <span style={{ fontSize: 18, fontWeight: 800, color: materialTotal > 0 ? '#1D4ED8' : '#B0ABA4', fontFamily: "'Bricolage Grotesque', sans-serif", lineHeight: 1.1 }}>{tM('itemPriceHuf', { amount: fmt(materialTotal) })}</span>
                  </div>
                </div>
              </SectionPod>
            );
          })()}

          {/* ── Pod 3: Sections & Items ── */}
          <SectionPod
            isOpen={openSectionPods.sections}
            onToggle={() => toggleSectionPod('sections')}
            title={t('sectionsItemsPod')}
          >
            {/* Rooms header */}
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '2px 6px 0' }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 18, fontWeight: 700, color: 'rgba(255,255,255,0.65)' }}>
                {t('roomsHeader', { count: entries.length })}
              </span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.4)' }}>
                {tM('maxRoomsNote')}
              </span>
            </div>

            {/* Room cards */}
            {entries.map((entry, idx) => {
              const isNewEntry = survey.status === 'reopened' && survey.done_at && entry.created_at && new Date(entry.created_at) > new Date(survey.done_at);
              return (
                <RoomCard
                  key={entry.id}
                  entry={entry}
                  index={idx + 1}
                  survey={survey}
                  isNewEntry={isNewEntry}
                  isOpen={openRoomId === entry.id}
                  onToggle={() => setOpenRoomId(prev => prev === entry.id ? null : entry.id)}
                  onMore={() => { setActiveRoomId(entry.id); setActiveRoomName(entry.name); setSheet('room'); }}
                  items={surveyItems.filter(it => it.entry_id === entry.id && it.is_confirmed)}
                  pendingCount={surveyItems.filter(it => it.entry_id === entry.id && !it.is_confirmed).length}
                  onAddItem={() => { if (guardReadOnly()) return; setItemSheet({ mode: 'add', entryId: entry.id }); }}
                  onEditItem={(item) => { if (guardReadOnly()) return; setItemSheet({ mode: 'edit', item, entryId: entry.id }); }}
                  onDeleteItem={(item) => { if (guardReadOnly()) return; deleteSurveyItem(id, item.id).catch(() => {}); }}
                  isLoading={detailLoading}
                  onDictate={() => { if (guardReadOnly()) return; setDictateEntryId(entry.id); setDictateAudioTrig(n => n + 1); }}
                  onPromptSubmit={async (text, withProducts) => { if (guardReadOnly()) return; await handleRoomTranscript(text, entry.id, withProducts); }}
                  promptStatus={promptStatus}
                  promptError={promptError}
                  onPromptDone={() => { setPromptStatus('idle'); setPromptError(''); }}
                  dictateStatus={dictateEntryId === entry.id ? dictateAiStatus : 'idle'}
                  dictateError={dictateEntryId === entry.id ? dictateError : ''}
                  onTemplate={() => { if (guardReadOnly()) return; setTemplateSheet({ entryId: entry.id }); }}
                  enqueue={showMemberActions && canAdd ? enqueue : undefined}
                  onAddMedia={showMemberActions && !canAdd ? () => guardReadOnly() : undefined}
                  surveyId={id}
                  onMediaOpen={() => setRoomMediaSheet(entry.id)}
                  onSketchOpen={() => setRoomSketchSheet(entry.id)}
                  onAddSketch={showMemberActions ? (() => { if (guardReadOnly()) return; setSketchEntryId(entry.id); setEditingSketch(null); setShowSketch(true); }) : undefined}
                  drawings={(surveyDrawingsBySurvey[id] || []).filter(d => d.entry_id === entry.id)}
                  itemCount={surveyItems.filter(it => it.entry_id === entry.id).length}
                />
              );
            })}

            {/* Add section dashed button */}
            {showMemberActions && entries.length < 30 && (
              <button
                type="button"
                onClick={() => { if (guardReadOnly()) return; setEditRoomEntry('new'); }}
                style={{ width: '100%', height: 52, border: '1.5px dashed rgba(255,255,255,0.2)', borderRadius: 20, background: 'transparent', color: 'rgba(255,255,255,0.55)', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                {tM('addRoomDashed')}
              </button>
            )}

            {/* Linked InfoPod */}
            {(linkedQuote || linkedProject) && (
              <InfoPod
                isOpen={openPods.linked}
                onToggle={() => togglePod('linked')}
                title={tM('linkedSectionLabel')}
              >
                {linkedQuote && (
                  <button type="button" onClick={() => router.push(p(`/ajanlatok/${linkedQuote.id}`))} style={{ width: '100%', minHeight: 60, boxSizing: 'border-box', padding: '10px 14px', border: 0, borderRadius: 22, background: '#FFF1E0', color: '#6B3300', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7zM14 3v5h5"/></svg>
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t('linkedQuote')} {linkedQuote.title}</span>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
                  </button>
                )}
                {linkedProject && (
                  <button type="button" onClick={() => router.push(p(`/projektek/${linkedProject.id}`))} style={{ width: '100%', minHeight: 60, boxSizing: 'border-box', padding: '10px 14px', border: 0, borderRadius: 22, background: '#E7F4EC', color: '#14532D', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8h18v12H3zM9 8V5h6v3"/></svg>
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t('linkedProject')} {linkedProject.name}</span>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
                  </button>
                )}
              </InfoPod>
            )}
          </SectionPod>

          {/* ── Pod 4: Transcripts ── */}
          {(() => {
            const surveyNotes = survey.voice_notes || [];
            const entryGroups = (surveyEntriesBySurvey[id] || [])
              .filter(e => (e.voice_notes || []).length > 0);
            if (surveyNotes.length === 0 && entryGroups.length === 0) return null;

            const renderNoteCard = (note, i, label) => (
              <button
                key={note.id || i}
                type="button"
                onClick={() => setTranscriptSheet({ label, index: i + 1, text: note.text })}
                style={{ width: '100%', display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 16px', border: 0, borderRadius: 20, background: '#fff', color: 'var(--m-ink)', textAlign: 'left', boxShadow: CARD_SHADOW, cursor: 'pointer', boxSizing: 'border-box' }}
              >
                <span style={{ flexShrink: 0, width: 40, height: 40, borderRadius: 20, background: '#D1FAF4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={SURVEY_BG} strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
                </span>
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 700 }}>{tM('recordingLabel', { n: i + 1 })}</span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: '#5A5F68', lineHeight: 1.4, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{note.text}</span>
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C9C5BA" strokeWidth="2.2" strokeLinecap="round" style={{ flexShrink: 0, marginTop: 4 }} aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
              </button>
            );

            return (
              <SectionPod
                isOpen={openSectionPods.transcripts}
                onToggle={() => toggleSectionPod('transcripts')}
                title={tM('transcriptsTitle')}
              >
                {/* General (survey-level) */}
                {surveyNotes.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.45)', paddingLeft: 4 }}>{tM('transcriptGroupGeneral')}</span>
                    {surveyNotes.map((note, i) => renderNoteCard(note, i, tM('transcriptGroupGeneral')))}
                  </div>
                )}
                {/* Per-room */}
                {entryGroups.map(entry => (
                  <div key={entry.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.45)', paddingLeft: 4 }}>{entry.name}</span>
                    {(entry.voice_notes || []).map((note, i) => renderNoteCard(note, i, entry.name))}
                  </div>
                ))}
              </SectionPod>
            );
          })()}

        </div>
      </div>

      {/* ── Bottom action bar ── */}
      {(isDone || canQuote) && (
        <div style={{ position: 'fixed', zIndex: 20, left: 0, right: 0, bottom: 0, boxSizing: 'border-box', padding: `28px 16px calc(18px + env(safe-area-inset-bottom))`, background: `linear-gradient(to top, ${SURVEY_DEEP} 65%, rgba(0,0,0,0))`, display: 'flex', gap: 10, pointerEvents: anySheet ? 'none' : 'auto' }}>
          {isDone && <button
            type="button"
            disabled={statusSaving}
            onClick={() => { setConfirmOp('reopen'); setSheet('confirm'); }}
            style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: '#fff', color: SURVEY_BG, fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.4)', cursor: 'pointer', opacity: statusSaving ? 0.7 : 1 }}
          >
            {t('reopenBtn')}
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4v6h6M20 20v-6h-6M20 10a8 8 0 00-14-3M4 14a8 8 0 0014 3"/></svg>
          </button>}
          {canQuote && (
            <button
              type="button"
              onClick={createQuoteFromSurvey}
              style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: 'var(--m-offer)', color: '#fff', fontSize: 17, fontWeight: 700, boxShadow: '0 14px 26px -12px rgba(14,17,22,0.6)', cursor: 'pointer' }}
            >
              {tM('pipeline.createQuote')}
            </button>
          )}
        </div>
      )}

      {/* ── Sheets ── */}

      {/* Transcript read-only sheet */}
      {transcriptSheet && (
        <Sheet
          onClose={() => setTranscriptSheet(null)}
          ariaLabel={tM('recordingLabel', { n: transcriptSheet.index })}
          title={tM('recordingLabel', { n: transcriptSheet.index })}
          maxHeight="92svh"
        >
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#5A5F68' }}>{transcriptSheet.label}</span>
          <p style={{ margin: 0, fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', lineHeight: 1.65 }}>{transcriptSheet.text}</p>
        </Sheet>
      )}

      {/* Survey context menu */}
      {sheet === 'menu' && (
        <Sheet onClose={closeSheet} ariaLabel={tM('surveyCtxTitle')} maxHeight="96svh">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>{survey.title}</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#5A5F68' }}>{client?.name ? `${client.name} · ` : ''}{tM('surveyMenuSub')}</span>
          </div>
          {surveyMenuItems.map((item, i) => (
            <SheetRow key={i} icon={item.icon} label={item.label} onClick={item.onClick} danger={item.danger} />
          ))}
        </Sheet>
      )}

      {/* Meta drawer */}
      {sheet === 'meta' && (
        <MetaSheet survey={survey} clients={clients} onSave={handleMetaSave} onClose={closeSheet} />
      )}

      {/* Room menu */}
      {sheet === 'room' && (
        <Sheet onClose={closeSheet} ariaLabel={tM('roomMenuTitle')} maxHeight="96svh">
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>{activeRoomName}</span>
          {roomMenuItems.map((item, i) => (
            <SheetRow key={i} icon={item.icon} label={item.label} onClick={item.onClick} danger={item.danger} />
          ))}
        </Sheet>
      )}

      {/* Confirm sheet */}
      {sheet === 'confirm' && confirmOp && CONFIRMS[confirmOp] && (
        <Sheet
          onClose={closeSheet}
          ariaLabel={CONFIRMS[confirmOp].title}
          footer={<ConfirmSheetButtons {...CONFIRMS[confirmOp]} onClose={closeSheet} />}
        >
          <ConfirmSheet {...CONFIRMS[confirmOp]} onClose={closeSheet} />
        </Sheet>
      )}

      {/* Locked options */}
      {sheet === 'locked' && (
        <Sheet
          onClose={closeSheet}
          ariaLabel={t('readOnly')}
          maxHeight="96svh"
          footer={
            <button type="button" onClick={closeSheet} style={{ height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>{tc('close')}</button>
          }
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>{t('readOnly')}</span>
          </div>
          <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.45, color: '#4A4F57' }}>{t('myOptions')}</span>
        </Sheet>
      )}

      {/* App-level sheets */}
      {appSheet === 'notifications' && <NotifSheet notifications={[]} onClose={() => setAppSheet(null)} />}
      {appSheet === 'messages'      && <MessagesSheet threads={[]} onClose={() => setAppSheet(null)} />}
      {appSheet === 'menu'          && <MenuSheet profile={currentUser} onLogout={() => { setAppSheet(null); logout(); }} onClose={() => setAppSheet(null)} />}

      {/* Property info sheet */}
      {sheet === 'property' && (
        <PropInfoSheet survey={survey} surveyId={id} canEdit={showOwnerActions && !isCollectiveFrozen} onSave={handlePropSave} onClose={closeSheet} />
      )}

      {/* Floor plans gallery sheet */}
      {sheet === 'layouts' && (
        <Sheet
          onClose={closeSheet}
          ariaLabel={tM('propFloorPlansCard', { count: layouts.length })}
          maxHeight="82dvh"
          gap={14}
          footer={showOwnerActions ? (
            <button type="button" onClick={() => { if (guardReadOnly()) return; closeSheet(); setAnalyzeSheet(true); }} style={{ minHeight: 56, border: 0, borderRadius: 28, background: '#0E1116', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
              {t('addLayout')}
            </button>
          ) : undefined}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexShrink: 0 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>{tM('propFloorPlansCard', { count: layouts.length })}</span>
            <button type="button" onClick={closeSheet} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {layouts.map(item => (
              <div key={item.id} style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', aspectRatio: '4/3', background: '#EDEAE0' }}>
                <button type="button" onClick={() => setPreviewImg(item.drive_view_url || item.thumbnail_url)} style={{ width: '100%', height: '100%', padding: 0, border: 0, cursor: 'pointer', display: 'block' }}>
                  <img src={item.thumbnail_url || item.drive_view_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </button>
                {showOwnerActions && (
                  <button type="button" onClick={() => { if (guardReadOnly()) return; deleteSurveyMedia(item.id, id, null, 'layout'); }} style={{ position: 'absolute', top: 6, right: 6, width: 32, height: 32, borderRadius: 16, border: 0, background: 'rgba(14,17,22,0.65)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>
                  </button>
                )}
              </div>
            ))}
          </div>
        </Sheet>
      )}

      {/* Sketches gallery sheet */}
      {sheet === 'sketches' && (
        <Sheet
          onClose={closeSheet}
          ariaLabel={tM('propSketchesCard', { count: drawings.filter(d => !d.entry_id).length })}
          maxHeight="82dvh"
          gap={14}
          footer={showOwnerActions ? (
            <button type="button" onClick={() => { if (guardReadOnly()) return; closeSheet(); setSketchEntryId(null); setShowSketch(true); }} style={{ minHeight: 56, border: 0, borderRadius: 28, background: '#0E1116', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
              {tM('propAddSketch')}
            </button>
          ) : undefined}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexShrink: 0 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>{tM('propSketchesCard', { count: drawings.filter(d => !d.entry_id).length })}</span>
            <button type="button" onClick={closeSheet} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {drawings.filter(d => !d.entry_id).map(d => (
              <div key={d.id} style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', aspectRatio: '4/3', background: '#F7F5EF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <button type="button" onClick={() => { if (isOwner || isKollektivOwner) { if (guardReadOnly()) return; setSheet(null); setSketchEntryId(null); setEditingSketch(d); setShowSketch(true); } else { setPreviewSketch(d); } }} style={{ width: '100%', height: '100%', padding: 8, boxSizing: 'border-box', border: 0, background: 'transparent', cursor: 'pointer' }}
                  dangerouslySetInnerHTML={{ __html: d.svg_data?.replace(/<svg/, '<svg style="width:100%;height:100%;display:block;pointer-events:none"') || '' }}
                />
                {showOwnerActions && (
                  <button type="button" onClick={() => { if (guardReadOnly()) return; deleteSurveyDrawing(id, d.id); }} style={{ position: 'absolute', top: 6, right: 6, width: 32, height: 32, borderRadius: 16, border: 0, background: 'rgba(14,17,22,0.65)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>
                  </button>
                )}
              </div>
            ))}
          </div>
        </Sheet>
      )}

      {/* Room media sheet */}
      {roomMediaSheet && (() => {
        const sheetEntry = entries.find(e => e.id === roomMediaSheet);
        if (!sheetEntry) return null;
        const sheetMedia = sheetEntry.media || [];
        return (
          <Sheet
            onClose={() => setRoomMediaSheet(null)}
            ariaLabel={tM('roomPhotoBadge', { count: sheetMedia.length })}
            maxHeight="82dvh"
            gap={14}
            footer={showMemberActions ? (
              <>
                <button type="button" onClick={() => { if (guardReadOnly()) return; setShowRoomMediaPicker(true); }} style={{ minHeight: 56, border: 0, borderRadius: 28, background: '#0E1116', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', width: '100%' }}>
                  {tM('roomPhotoVideo')}
                </button>
                <input ref={roomMediaInputRef} type="file" accept={canUploadVideoMain ? 'image/*,video/*' : 'image/*'} multiple capture="environment" style={{ display: 'none' }} onChange={e => {
                  const raw = Array.from(e.target.files || []);
                  e.target.value = '';
                  if (raw.length && enqueue) enqueue(raw, { surveyId: id, entryId: roomMediaSheet, mediaType: 'photo' });
                }} />
                <input ref={roomGalleryRef} type="file" accept={canUploadVideoMain ? 'image/*,video/*' : 'image/*'} multiple style={{ display: 'none' }} onChange={e => {
                  const raw = Array.from(e.target.files || []);
                  e.target.value = '';
                  if (raw.length && enqueue) enqueue(raw, { surveyId: id, entryId: roomMediaSheet, mediaType: 'photo' });
                }} />
                <BottomSheet
                  isOpen={showRoomMediaPicker}
                  onClose={() => setShowRoomMediaPicker(false)}
                  title={tM('roomPhotoVideo')}
                  actions={[
                    { icon: ({ size, color }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>, label: tM('fromGallery'), onClick: () => roomGalleryRef.current?.click() },
                    { icon: ({ size, color }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/></svg>, label: tM('takePhoto'), onClick: () => roomMediaInputRef.current?.click() },
                  ]}
                />
              </>
            ) : undefined}
          >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexShrink: 0 }}>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>{sheetEntry.name} · {tM('roomPhotoBadge', { count: sheetMedia.length })}</span>
                <button type="button" onClick={() => setRoomMediaSheet(null)} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {sheetMedia.map(item => {
                  const isVideo = item.mime_type?.startsWith('video/') || !item.thumbnail_url;
                  return (
                  <div key={item.id} style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', aspectRatio: '4/3', background: '#EDEAE0' }}>
                    <button type="button" onClick={() => { setPreviewImg(item.drive_view_url || item.thumbnail_url); setPreviewIsVideo(isVideo); }} style={{ width: '100%', height: '100%', padding: 0, border: 0, cursor: 'pointer', display: 'block' }}>
                      {isVideo ? (
                        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, background: '#1A1D22', color: '#fff' }}>
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
                          <span style={{ fontSize: 11, fontWeight: 600, opacity: 0.7, maxWidth: '90%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.file_name || 'video'}</span>
                        </div>
                      ) : (
                        <img src={item.thumbnail_url || item.drive_view_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      )}
                    </button>
                    {(isOwner || isKollektivOwner || item.uploaded_by === currentUser?.id) && (
                      <button type="button" onClick={() => { if (guardReadOnly()) return; deleteSurveyMedia(item.id, id, sheetEntry.id, 'photo'); }} style={{ position: 'absolute', top: 6, right: 6, width: 32, height: 32, borderRadius: 16, border: 0, background: 'rgba(14,17,22,0.65)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>
                      </button>
                    )}
                  </div>
                );
                })}
              </div>
          </Sheet>
        );
      })()}

      {/* Section sketch sheet */}
      {roomSketchSheet && (() => {
        const sketchEntry  = entries.find(e => e.id === roomSketchSheet);
        if (!sketchEntry) return null;
        const entryDrawings = drawings.filter(d => d.entry_id === roomSketchSheet);
        return (
          <Sheet
            onClose={() => setRoomSketchSheet(null)}
            ariaLabel={sketchEntry.name}
            maxHeight="82dvh"
            gap={14}
            footer={showMemberActions ? (
              <button type="button" onClick={() => { if (guardReadOnly()) return; setRoomSketchSheet(null); setSketchEntryId(roomSketchSheet); setEditingSketch(null); setShowSketch(true); }} style={{ minHeight: 56, border: 0, borderRadius: 28, background: '#0E1116', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                {tM('propAddSketch')}
              </button>
            ) : undefined}
          >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexShrink: 0 }}>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116' }}>{sketchEntry.name} · {tM('roomMediaSketches')}</span>
                <button type="button" onClick={() => setRoomSketchSheet(null)} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {entryDrawings.map(d => (
                  <div key={d.id} style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', aspectRatio: '4/3', background: '#F0EDE6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <button
                      type="button"
                      onClick={() => { if (isOwner || !!myCollectiveRole) { if (guardReadOnly()) return; setRoomSketchSheet(null); setSketchEntryId(roomSketchSheet); setEditingSketch(d); setShowSketch(true); } else { setPreviewSketch(d); } }}
                      style={{ width: '100%', height: '100%', padding: 8, boxSizing: 'border-box', border: 0, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      dangerouslySetInnerHTML={{ __html: d.svg_data?.replace(/<svg/, '<svg style="width:100%;height:100%;display:block;pointer-events:none"') || '' }}
                    />
                    {(isOwner || isKollektivOwner || d.created_by === currentUser?.id) && (
                      <button type="button" onClick={() => { if (guardReadOnly()) return; deleteSurveyDrawing(id, d.id); }} style={{ position: 'absolute', top: 6, right: 6, width: 32, height: 32, borderRadius: 16, border: 0, background: 'rgba(14,17,22,0.65)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>
                      </button>
                    )}
                  </div>
                ))}
              </div>
          </Sheet>
        );
      })()}

      {/* Image / video lightbox */}
      {previewImg && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(14,17,22,0.95)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '14px 16px', flexShrink: 0 }}>
            <button type="button" onClick={() => { setPreviewImg(null); setPreviewIsVideo(false); }} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(255,255,255,0.14)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, minHeight: 0 }}>
            {previewIsVideo ? (
              <video src={previewImg} controls autoPlay style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 16 }} />
            ) : (
              <img src={previewImg} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 16 }} />
            )}
          </div>
        </div>
      )}

      {/* Sketch preview */}
      {previewSketch && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(14,17,22,0.95)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', flexShrink: 0 }}>
            {showOwnerActions && (
              <button type="button" onClick={() => { if (guardReadOnly()) return; deleteSurveyDrawing(id, previewSketch.id); setPreviewSketch(null); }} style={{ height: 44, padding: '0 16px', border: 0, borderRadius: 22, background: 'rgba(183,28,28,0.9)', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                {tc('delete')}
              </button>
            )}
            <span style={{ flex: 1 }} />
            <button type="button" onClick={() => setPreviewSketch(null)} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(255,255,255,0.14)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, minHeight: 0, background: '#F7F5EF', margin: '0 16px 16px', borderRadius: 24 }}
            dangerouslySetInnerHTML={{ __html: previewSketch.svg_data?.replace(/<svg/, '<svg style="max-width:100%;max-height:100%;display:block;margin:auto"') || '' }}
          />
        </div>
      )}

      {/* Drawing pad — full-height bottom sheet */}
      {showSketch && (
        <>
          <button type="button" onClick={() => { if (sketchSaving) return; if (sketchDirty) { setSketchDiscardConfirm(true); } else { setShowSketch(false); setEditingSketch(null); } }} aria-label={tc('close')} style={{ position: 'fixed', inset: 0, zIndex: 48, border: 0, background: 'rgba(14,17,22,0.5)', cursor: 'pointer' }} />
          <div role="dialog" aria-label={tM('propAddSketch')} style={{ position: 'fixed', zIndex: 50, left: 0, right: 0, bottom: 0, height: '96dvh', borderRadius: '24px 24px 0 0', background: '#fff', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px 8px', flexShrink: 0, borderBottom: '1px solid #EDEBE5' }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, color: '#0E1116' }}>{tM('propAddSketch')}</span>
              <button type="button" onClick={() => { if (sketchSaving) return; if (sketchDirty) { setSketchDiscardConfirm(true); } else { setShowSketch(false); setEditingSketch(null); } }} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#F0F0F2', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
              <DrawingPad
                ref={drawingPadRef}
                backgroundSvg={editingSketch?.svg_data}
                onDirtyChange={(dirty) => setSketchDirty(dirty)}
                onSave={async (newSvg) => {
                  setSketchSaving(true);
                  try {
                    const extractInner = s => s?.match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1] ?? '';
                    let finalSvg = newSvg;
                    if (editingSketch) {
                      const oldInner = extractInner(editingSketch.svg_data);
                      const newInner = extractInner(newSvg);
                      if (!newInner.trim()) { setShowSketch(false); setEditingSketch(null); setSketchSaving(false); setSketchDirty(false); return; }
                      finalSvg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="800" height="760" viewBox="0 0 800 760">${oldInner}${newInner}</svg>`;
                      await deleteSurveyDrawing(id, editingSketch.id);
                    }
                    await createSurveyDrawing(id, { svg_data: finalSvg, entry_id: sketchEntryId });
                    setShowSketch(false);
                    setEditingSketch(null);
                    setSketchDirty(false);
                  } catch {}
                  setSketchSaving(false);
                }}
                onCancel={() => { setShowSketch(false); setEditingSketch(null); setSketchDirty(false); setSketchDiscardConfirm(false); }}
                saving={sketchSaving}
              />
              {sketchDiscardConfirm && (
                <div style={{ position: 'absolute', inset: 0, zIndex: 10, background: 'rgba(255,255,255,0.96)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
                  <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', textAlign: 'center' }}>{tD('unsavedWarning')}</span>
                  <div style={{ display: 'flex', gap: 10, width: '100%' }}>
                    <button type="button" onClick={() => setSketchDiscardConfirm(false)} style={{ flex: 1, height: 56, border: 0, borderRadius: 28, background: '#F0F0F2', color: '#0E1116', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
                      {tD('keepDrawing')}
                    </button>
                    <button type="button" onClick={() => { setShowSketch(false); setEditingSketch(null); setSketchDirty(false); setSketchDiscardConfirm(false); }} style={{ flex: 1, height: 56, border: 0, borderRadius: 28, background: '#B71C1C', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
                      {tD('discardBtn')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Analyze layout sheet */}
      {analyzeSheet && (
        <Sheet onClose={() => setAnalyzeSheet(false)} ariaLabel={t('ctxAddLayout')} maxHeight="94svh" gap={14}>
          <AnalyzeLayoutSheet
            surveyId={id}
            existingEntries={entries}
            onCreated={() => fetchSurveyMedia(id).catch(() => {})}
            onClose={() => setAnalyzeSheet(false)}
            createSurveyEntry={createSurveyEntry}
          />
        </Sheet>
      )}

      {/* Room editor sheet */}
      {editRoomEntry && (
        <Sheet onClose={() => setEditRoomEntry(null)} ariaLabel={editRoomEntry === 'new' ? tM('addRoomDashed') : editRoomEntry.name} maxHeight="94svh" gap={14}>
          <RoomEditorSheet
            entry={editRoomEntry === 'new' ? null : editRoomEntry}
            surveyId={id}
            onClose={() => setEditRoomEntry(null)}
            onCreate={handleAddRoom}
          />
        </Sheet>
      )}

      {itemSheet && (
        <ItemSheet
          initial={itemSheet.mode === 'edit' ? itemSheet.item : null}
          entryId={itemSheet.entryId}
          surveyId={id}
          onSave={handleSaveItem}
          onDelete={handleDeleteItem}
          onClose={() => setItemSheet(null)}
          tS={t}
          tM={tM}
          tc={tc}
        />
      )}

      {templateSheet && (
        <TemplatePicker
          initialEntryCount={surveyItems.filter(it => it.entry_id === templateSheet.entryId && it.is_confirmed).length}
          onClose={() => setTemplateSheet(null)}
          applyFn={handleApplyTemplate}
          hidePrices
          accentColor={SURVEY_BG}
        />
      )}

      {/* Hidden room dictation recorder — triggered via externalTrigger */}
      <div style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} aria-hidden="true">
        <AudioRecorder
          size="sm"
          disabled={dictateAiStatus !== 'idle'}
          externalTrigger={dictateAudioTrig}
          hideTriggerButton={true}
          onTranscript={handleRoomTranscript}
          onError={msg => { setDictateError(msg); setDictateAiStatus('error'); }}
          hint={dictateEntryId ? (entries.find(e => e.id === dictateEntryId)?.name || '') : ''}
          instructions={tM('surveyDictateInstructions')}
          example={tM('surveyDictateExample')}
        />
      </div>

      {transfer.element}
    </div>
  );
}

export default function SurveyDetailMobile() {
  return <ReadOnlyUpgradeMobileProvider><SurveyDetailMobileInner /></ReadOnlyUpgradeMobileProvider>;
}
