'use client';

import SvgImage from '@/components/SvgImage';
import { useState, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { formatMoney } from '@/lib/constants';
import Sheet from '@/components/mobile/Sheet';
import { EntryRow, SwipeToDismiss } from '@/app/[locale]/ajanlatok/mobile/OfferItemsMobile';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';

// ─── Chip ─────────────────────────────────────────────────────────────────────
export function Chip({ label }) {
  return (
    <span style={{ height: 26, padding: '0 10px', borderRadius: 13, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', background: '#F0F0F2', color: '#2B3038' }}>
      {label}
    </span>
  );
}

// ─── OfferRoomCard ────────────────────────────────────────────────────────────
export function OfferRoomCard({ sec, index, isOpen, onToggle, onMore, onAddEntry, onEditEntry, onDeleteEntry, onUseTemplate, onDictate, onDims, canEdit, isLocked, userCurrency, tM,
  sectionMedia = [], sectionDrawings = [], onMediaOpen, onSketchOpen, onAddSketch, onUploadMedia, onBeforeUpload }) {
  const tSD = useTranslations('surveyDetail');
  const photoInputRef = useRef(null);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState(null);
  const { allowed: canUseAI } = useFeatureGate('ai_prompts');
  const { allowed: canUseTemplates, upgradeTarget: templateUpgradeTarget } = useFeatureGate('templates_manual');
  const [aiUpgradeOpen, setAiUpgradeOpen] = useState(false);
  const [templateUpgradeOpen, setTemplateUpgradeOpen] = useState(false);

  const entryCount = (sec.entries || []).length;
  const secTotal   = (sec.entries || []).reduce((a, e) => a + Number(e.amount_huf || 0), 0);

  const w = parseFloat(sec.width_m)  || 0;
  const l = parseFloat(sec.length_m) || 0;
  const h = parseFloat(sec.height_m) || 0;

  const floor     = w && l ? w * l : 0;
  const wallGross = (w && l && h) ? 2 * (w + l) * h : 0;
  const wins      = (sec.window_count || 0) * 1.5;
  const doors     = (sec.door_count   || 0) * 2.0;
  const wallNet   = Math.max(0, wallGross - wins - doors);
  const hasArea   = floor > 0 || wallGross > 0;

  const f = (n) => String(Number(n).toFixed(1)).replace('.', ',');

  const CARD_SHADOW = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.70), 0 3px 6px -2px rgba(0,0,0,0.30)';

  return (
    <article style={{ borderRadius: 26, background: '#fff', overflow: 'hidden', boxShadow: CARD_SHADOW }}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          style={{ flex: 1, minWidth: 0, minHeight: 84, boxSizing: 'border-box', padding: '12px 8px 12px 16px', border: 0, background: 'transparent', color: 'var(--m-ink)', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}
        >
          <span style={{ flexShrink: 0, width: 52, height: 52, borderRadius: 17, background: 'var(--m-offer, #6D3FD1)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, fontWeight: 700, fontFamily: "'Bricolage Grotesque', sans-serif" }}>
            {index}
          </span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span style={{ fontSize: 16, fontWeight: 700, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', color: 'var(--m-ink)', lineHeight: 1.25 }}>{sec.name}</span>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 14, fontWeight: 700, color: '#4A4F57', letterSpacing: '-0.01em' }}>
              {formatMoney(secTotal, userCurrency)}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={onMore}
          aria-label="Szekció menü"
          style={{ flexShrink: 0, width: 48, height: 48, marginRight: 8, border: 0, borderRadius: 24, background: 'transparent', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>
        </button>
      </div>

      <div className={`pod-anim${isOpen ? ' open' : ''}`}>
        <div>
        <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {(sec.window_count > 0 || sec.door_count > 0) && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {sec.window_count > 0 && <Chip label={tM('roomWinBadge', { count: sec.window_count })} />}
              {sec.door_count   > 0 && <Chip label={tM('roomDoorBadge', { count: sec.door_count })} />}
            </div>
          )}
          {/* Media row — Photos | Sketches (mirrors survey RoomCard) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>

            {/* Photos col */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#5A5F68' }}>
                {tM('roomMediaPhotos')}{sectionMedia.length > 0 ? ` · ${sectionMedia.length}` : ''}
              </span>
              <button type="button" onClick={onMediaOpen}
                style={{ height: 76, borderRadius: 14, border: 0, padding: 0, overflow: 'hidden', cursor: 'pointer', display: 'grid', gridTemplateColumns: sectionMedia.length > 1 ? '1fr 1fr' : '1fr', gap: 2, background: '#F0EDE6' }}>
                {sectionMedia.length > 0 ? sectionMedia.slice(0, 2).map((item, i) => {
                  const isVideo = item.mime_type?.startsWith('video/');
                  const isLast  = i === 1 && sectionMedia.length > 2;
                  return (
                    <span key={item.id} style={{ position: 'relative', background: isVideo ? '#1A1D22' : `url(${item.thumbnail_url || item.cdn_url}) center/cover`, display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                      {isVideo && <svg width="16" height="16" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>}
                      {isLast && <span style={{ position: 'absolute', inset: 0, background: 'rgba(14,17,22,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff' }}>+{sectionMedia.length - 1}</span>}
                    </span>
                  );
                }) : (
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#B0ADA6' }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3"/></svg>
                  </span>
                )}
              </button>
              {(canEdit || onBeforeUpload) && (
                <button type="button" onClick={() => { if (onBeforeUpload?.()) return; photoInputRef.current?.click(); }}
                  style={{ height: 34, border: '1.5px dashed #C9C5BA', borderRadius: 10, background: 'transparent', color: '#5A5F68', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                  {tM('roomPhotoVideo')}
                </button>
              )}
              <input ref={photoInputRef} type="file" accept="image/*,video/*" multiple capture="environment" style={{ display: 'none' }}
                onChange={e => { const raw = Array.from(e.target.files || []); e.target.value = ''; if (raw.length && onUploadMedia) onUploadMedia(raw); }} />
            </div>

            {/* Sketches col */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#5A5F68' }}>
                {tM('roomMediaSketches')}{sectionDrawings.length > 0 ? ` · ${sectionDrawings.length}` : ''}
              </span>
              <button type="button" onClick={onSketchOpen}
                style={{ height: 76, borderRadius: 14, border: 0, padding: 0, overflow: 'hidden', cursor: 'pointer', display: 'grid', gridTemplateColumns: sectionDrawings.length > 1 ? '1fr 1fr' : '1fr', gap: 2, background: '#F7F5EF' }}>
                {sectionDrawings.length > 0 ? sectionDrawings.slice(0, 2).map((d, i) => {
                  const isLast = i === 1 && sectionDrawings.length > 2;
                  return (
                    <span key={d.id} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', overflow: 'hidden' }}>
                      <span style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><SvgImage svg={d.svg_data} /></span>
                      {isLast && <span style={{ position: 'absolute', inset: 0, background: 'rgba(14,17,22,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff' }}>+{sectionDrawings.length - 1}</span>}
                    </span>
                  );
                }) : (
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#B0ADA6' }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M12 19l7-7-3-3-7 7v3h3zM16 5l3 3"/></svg>
                  </span>
                )}
              </button>
              <button type="button" onClick={onAddSketch}
                style={{ height: 34, border: '1.5px dashed #C9C5BA', borderRadius: 10, background: 'transparent', color: '#5A5F68', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                {tM('propAddSketch')}
              </button>
            </div>

          </div>

          {/* Entries inline list */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#5A5F68' }}>
                {tM('roomItemsBadge', { count: entryCount })}
              </span>
              {!isLocked && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" onClick={() => canUseAI ? onDictate() : setAiUpgradeOpen(true)} style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 14, background: '#E2F3E8', color: '#14532D', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 1a4 4 0 014 4v6a4 4 0 01-8 0V5a4 4 0 014-4zM4.5 11.5A7.5 7.5 0 0012 19a7.5 7.5 0 007.5-7.5M12 19v4M8 23h8"/></svg>
                    {tM('roomDictate')}
                  </button>
                  <button type="button" onClick={() => canUseTemplates ? onUseTemplate() : setTemplateUpgradeOpen(true)} style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 14, background: 'var(--m-offer-tint, #EDE7FB)', color: 'var(--m-offer-ink, #4A2796)', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M12 11v6M9 14h6"/></svg>
                    {tM('roomUseTemplate')}
                  </button>
                  {aiUpgradeOpen && <UpgradePrompt target="premium" color="#6D3FD1" isOpen={aiUpgradeOpen} onClose={() => setAiUpgradeOpen(false)} />}
                  {templateUpgradeOpen && <UpgradePrompt target={templateUpgradeTarget || 'basic'} color="#6D3FD1" isOpen={templateUpgradeOpen} onClose={() => setTemplateUpgradeOpen(false)} />}
                </div>
              )}
            </div>
            {entryCount === 0 ? (
              <div style={{ padding: '10px 0 6px', fontSize: 13, color: '#B0ADA6', fontWeight: 600 }}>
                {/* empty — add button below is enough */}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(sec.entries || []).map(entry => (
                  canEdit && !isLocked
                    ? (
                      <SwipeToDismiss key={entry.id} onDismiss={() => setConfirmDeleteEntry(entry)}>
                        <EntryRow entry={entry} onEdit={onEditEntry} userCurrency={userCurrency} />
                      </SwipeToDismiss>
                    )
                    : <EntryRow key={entry.id} entry={entry} onEdit={onEditEntry} userCurrency={userCurrency} />
                ))}
              </div>
            )}
            {canEdit && !isLocked && (
              <button type="button" onClick={onAddEntry}
                style={{ width: '100%', height: 44, marginTop: 6, border: '1.5px dashed #C9C5BA', borderRadius: 14, background: 'transparent', color: '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                {tM('roomAddItem')}
              </button>
            )}
          </div>
          {hasArea && (
            <div style={{ padding: '10px 12px', borderRadius: 18, background: '#F7F6F2', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#5A5F68', marginBottom: 4 }}>{tSD('areaSummaryHeader')}</span>
              {floor > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, padding: '4px 0', borderTop: '1px solid #ECEAE4', color: 'var(--m-ink)' }}>
                  <span>{tSD('areaSummaryFloor')}</span><b>{f(floor)} m²</b>
                </div>
              )}
              {wallGross > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, padding: '4px 0', borderTop: '1px solid #ECEAE4', color: 'var(--m-ink)' }}>
                  <span>{tSD('areaSummaryWallGross')}</span><b>{f(wallGross)} m²</b>
                </div>
              )}
              {(sec.window_count > 0 || sec.door_count > 0) && wallGross > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, padding: '4px 0', borderTop: '1px solid #ECEAE4', color: '#9B1C1C' }}>
                  <span>{tSD('areaSummaryDeductions', { windowCount: sec.window_count || 0, doorCount: sec.door_count || 0 })}</span>
                  <b>−{f(wins + doors)} m²</b>
                </div>
              )}
              {wallNet > 0 && (sec.window_count > 0 || sec.door_count > 0) && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, padding: '4px 0', borderTop: '1px solid #ECEAE4', color: 'var(--m-ink)' }}>
                  <span>{tSD('areaSummaryWallNet')}</span><b>{f(wallNet)} m²</b>
                </div>
              )}
              <span style={{ fontSize: 11, fontWeight: 600, color: '#9B9690', marginTop: 2 }}>{tSD('areaSummaryFootnote')}</span>
            </div>
          )}
        </div>
        </div>
      </div>

      {/* Delete entry confirm sheet */}
      {confirmDeleteEntry && (
        <Sheet
          onClose={() => setConfirmDeleteEntry(null)}
          ariaLabel={tM('itemDeleteConfirmTitle')}
          footer={
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={() => setConfirmDeleteEntry(null)} aria-label={tM('itemDeleteConfirmCancel')}
                style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
              <button type="button" onClick={() => { onDeleteEntry?.(confirmDeleteEntry.id); setConfirmDeleteEntry(null); }}
                style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#B71C1C', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer' }}>
                {tM('itemDeleteConfirmBtn')}
              </button>
            </div>
          }
        >
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: 'var(--m-ink)', lineHeight: 1.2 }}>
            {tM('itemDeleteConfirmTitle')}
          </span>
          <span style={{ fontSize: 15, color: '#4A4F57', lineHeight: 1.5 }}>
            „{confirmDeleteEntry.work_description}"
          </span>
        </Sheet>
      )}
    </article>
  );
}
