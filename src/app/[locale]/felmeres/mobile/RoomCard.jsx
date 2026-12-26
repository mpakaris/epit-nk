'use client';

import SvgImage from '@/components/SvgImage';
import { useState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import BottomSheet from '@/components/mobile/BottomSheet';
import AudioRecorder from '@/components/AudioRecorder';
import Sheet from '@/components/mobile/Sheet';
import { SwipeToDismiss } from '@/app/[locale]/felmeres/mobile/ItemsMobile';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';
import { PHOTOS_PER_SECTION } from '@/lib/featureGates';
import { LIMIT } from '@/lib/textLimits';

export const SURVEY_BG   = '#0A7F72';

export const ITEM_TYPE_BG = {
  material:  '#eff6ff',
  labour:    '#fff7ed',
  equipment: '#f0f9ff',
  transport: '#fdf4ff',
  other:     '#f1f5f9',
};

export const ITEM_TYPE_FG = {
  material:  '#1d4ed8',
  labour:    '#c2410c',
  equipment: '#0369a1',
  transport: '#a21caf',
  other:     '#475569',
};

export const WINDOW_M2 = 1.5;

export const DOOR_M2   = 2.0;

export function f(n) { return String(Number(n).toFixed(1)).replace('.', ','); }

export function RoomCard({ entry, survey, isNewEntry, isOpen, onToggle, onMore, items = [], onAddItem, onEditItem, onDeleteItem, onDictate, onPromptSubmit, onPromptDone, onTemplate, enqueue, onAddMedia, surveyId, onMediaOpen, onSketchOpen, onAddSketch, drawings = [], itemCount = 0, pendingCount = 0, index = 1, dictateStatus = 'idle', dictateError = '', promptStatus = 'idle', promptError = '', isLoading = false }) {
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
                      <span style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><SvgImage svg={d.svg_data} /></span>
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
            <textarea maxLength={LIMIT.prompt}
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

export function Chip({ label }) {
  return (
    <span style={{ height: 26, padding: '0 10px', borderRadius: 13, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', background: '#F0F0F2', color: '#2B3038' }}>
      {label}
    </span>
  );
}
