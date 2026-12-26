'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { MAX_DIARY_PHOTOS } from '@/lib/constants';
import { processMediaFile } from '@/lib/mediaGate';
import { LIMIT } from '@/lib/textLimits';
import { generateVideoThumbnail } from '@/lib/videoThumbnail';
import Lightbox from '@/components/Lightbox';
import Sheet from '@/components/mobile/Sheet';
import { PROJ_BG } from '../projectDetailShared';
import { CloseBtnDark, INPUT_STYLE } from './sheetParts';
import { trackUploadIf } from '@/lib/uploadStatus';

const EMPTY = { title: '', date: '', workType: '', body: '', internalNote: '', isPublic: false };

/** New diary note. Stays mounted while closed, so a half-written note is kept. */
export default function DiaryAddSheet({ open, onClose, projectId, isOwner, isKollektivOwner, seesOwner, ownerOnly, guardReadOnly, handleReadOnly, onError }) {
  const t = useTranslations('projectDetail');
  const tDiary = useTranslations('diary');
  const { createDiaryEntry, uploadDiaryPhotos } = useApp();
  const [diaryForm, setDiaryForm] = useState(EMPTY);
  const [diaryFiles, setDiaryFiles] = useState([]);
  const [diaryPreviews, setDiaryPreviews] = useState([]);
  const [savingDiary, setSavingDiary] = useState(false);
  const [lightboxDiaryDraft, setLightboxDiaryDraft] = useState(null); // { items, startIndex }
  const diaryCameraRef = useRef(null);
  const diaryGalleryRef = useRef(null);

  const handleAddDiary = async () => {
    if (guardReadOnly()) return;
    if (!diaryForm.title.trim()) return;
    setSavingDiary(true);
    try {
      await trackUploadIf(diaryFiles.length > 0, async () => {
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
      });
      onClose();
      setDiaryForm(EMPTY);
      setDiaryFiles([]);
      setDiaryPreviews([]);
    } catch (err) {
      if (handleReadOnly(err)) return;
      onError(err.message || t('saveError'));
    } finally {
      setSavingDiary(false);
    }
  };

  const canSaveDiary = !savingDiary && diaryForm.title.trim();

  return (
    <>
      {open && (
      <Sheet
        onClose={() => onClose()}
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
            <CloseBtnDark onClick={() => onClose()} />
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
            <input maxLength={LIMIT.name} autoFocus type="text" value={diaryForm.title} onChange={e => setDiaryForm(f => ({ ...f, title: e.target.value }))} placeholder={tDiary('entryTitlePlaceholder')} style={INPUT_STYLE} />
          </label>

          {/* Date + Work type */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryDate')}</span>
              <input type="date" value={diaryForm.date || new Date().toISOString().slice(0, 10)} onChange={e => setDiaryForm(f => ({ ...f, date: e.target.value }))} style={{ ...INPUT_STYLE, padding: '0 10px' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryWorkType')}</span>
              <input maxLength={LIMIT.name} type="text" value={diaryForm.workType} onChange={e => setDiaryForm(f => ({ ...f, workType: e.target.value }))} placeholder={tDiary('entryWorkTypePlaceholder')} style={INPUT_STYLE} />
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
          {seesOwner && <button type="button" onClickCapture={ownerOnly} onClick={() => setDiaryForm(f => ({ ...f, isPublic: !f.isPublic }))}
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
      )}

    {lightboxDiaryDraft && (
      <Lightbox
        media={lightboxDiaryDraft.items}
        startIndex={lightboxDiaryDraft.startIndex}
        onClose={() => setLightboxDiaryDraft(null)}
      />
    )}
    </>
  );
}
