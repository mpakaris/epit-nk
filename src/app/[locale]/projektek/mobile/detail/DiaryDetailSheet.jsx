'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { formatDate } from '@/lib/constants';
import { apiFetch } from '@/lib/apiFetch';
import { LIMIT } from '@/lib/textLimits';
import Lightbox from '@/components/Lightbox';
import Sheet from '@/components/mobile/Sheet';
import { ConfirmModal } from '@/components/Modal';
import { PROJ_BG } from '../projectDetailShared';
import { CloseBtnDark } from './sheetParts';
import { trackUpload } from '@/lib/uploadStatus';

const INPUT = { width: '100%', boxSizing: 'border-box', border: 0, borderRadius: 18, background: '#fff', padding: '0 14px', fontSize: 15, fontWeight: 500, color: 'var(--m-ink)', outline: 0, boxShadow: '0 1px 0 rgba(14,17,22,0.06), 0 8px 16px -10px rgba(14,17,22,0.3)' };

/** View or edit one diary note. Mount it with key={entry.id}: the form starts from the entry. */
export default function DiaryDetailSheet({ initialEntry, onClose, isClosed, isOwner, isKollektivOwner, isMember, seesOwner, ownerOnly, othersOnly, handleResponse, onDelete, onError }) {
  const t = useTranslations('projectDetail');
  const tDiary = useTranslations('diary');
  const { currentUser, uploadDiaryPhotos, refreshSupabaseData } = useApp();
  const [entry, setEntry] = useState(initialEntry); // photos change while open
  const [diaryDetailTitle, setDiaryDetailTitle] = useState(initialEntry.title || '');
  const [diaryDetailBody, setDiaryDetailBody] = useState(initialEntry.body || '');
  const [diaryDetailWorkType, setDiaryDetailWorkType] = useState(initialEntry.work_type || '');
  const [diaryDetailInternalNote, setDiaryDetailInternalNote] = useState(initialEntry.internal_note || '');
  const [diaryDetailIsPublic, setDiaryDetailIsPublic] = useState(initialEntry.is_public !== false);
  const [savingDiaryDetail, setSavingDiaryDetail] = useState(false);
  const [detailPhotoUploading, setDetailPhotoUploading] = useState(false);
  const [lightboxDiary, setLightboxDiary] = useState(null); // { photos, startIndex }
  const [confirmDelete, setConfirmDelete] = useState(null); // { photoId } for a photo, {} for the note
  const detailCameraRef = useRef(null);
  const detailGalleryRef = useRef(null);

  const photos = (entry.photos || []).filter(p => !p.is_private);
  const canEdit = !isClosed && ((isOwner || isKollektivOwner) || entry.created_by === currentUser?.id);

  const handleSaveDiaryDetail = async () => {
    if (!diaryDetailTitle.trim()) return;
    setSavingDiaryDetail(true);
    try {
      const res = await apiFetch(`/api/diary/${entry.id}`, {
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
        onError(error || t('saveError'));
        return;
      }
      refreshSupabaseData?.();
      onClose();
    } finally {
      setSavingDiaryDetail(false);
    }
  };

  const addPhotos = async (e) => {
    const files = Array.from(e.target.files || []); e.target.value = '';
    if (!files.length) return;
    setDetailPhotoUploading(true);
    try {
      await trackUpload(async () => {
        const uploaded = await uploadDiaryPhotos(entry.project_id, files);
        const res = await apiFetch(`/api/diary/${entry.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ add_photo_ids: uploaded.map(p => p.id) }) });
        setEntry(prev => ({ ...prev, photos: [...(prev.photos || []), ...uploaded] }));
        return res;
      });
    } catch {} finally { setDetailPhotoUploading(false); }
  };

  const deletePhoto = async (photoId) => {
    const res = await apiFetch(`/api/diary/photos/${photoId}`, { method: 'DELETE' });
    if (res.ok) setEntry(prev => ({ ...prev, photos: (prev.photos || []).filter(p => p.id !== photoId) }));
  };

  const actions = (canEdit || (isMember && !isClosed)) && (
    <div onClickCapture={othersOnly(entry.created_by)} style={{ display: 'flex', gap: 10 }}>
      <button onClick={() => setConfirmDelete({})} aria-label={tDiary('deleteEntry')}
        style={{ flex: 2, height: 56, border: 0, borderRadius: 28, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
      </button>
      <button onClick={handleSaveDiaryDetail} disabled={savingDiaryDetail || !diaryDetailTitle.trim()}
        style={{ flex: 10, height: 56, border: 0, borderRadius: 28, background: savingDiaryDetail || !diaryDetailTitle.trim() ? '#B9B5AA' : PROJ_BG, color: '#fff', fontSize: 16, fontWeight: 700, cursor: savingDiaryDetail || !diaryDetailTitle.trim() ? 'default' : 'pointer' }}>
        {savingDiaryDetail ? '…' : t('costTargetSave')}
      </button>
    </div>
  );

  return (
    <>
      <Sheet onClose={() => onClose()} ariaLabel={entry.title || tDiary('pageTitle')} maxHeight="94svh" footer={actions}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#8A8F97', display: 'block', marginBottom: 2 }}>
              {[entry.work_type, entry.entry_date ? formatDate(entry.entry_date) : null].filter(Boolean).join(' · ')}
            </span>
            <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 24, color: 'var(--m-ink)', display: 'block', lineHeight: 1.15 }}>{entry.title || '—'}</b>
          </div>
          <CloseBtnDark onClick={() => onClose()} />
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
                  <button type="button" aria-label={t('invoiceDeleteImage')} onClick={() => setConfirmDelete({ photoId: photo.id })} style={{ position: 'absolute', top: 2, right: 2, width: 22, height: 22, border: 0, borderRadius: 11, background: 'rgba(0,0,0,0.55)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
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
                <input ref={detailCameraRef} type="file" accept="image/*,video/*" capture="environment" style={{ display: 'none' }} onChange={addPhotos} />
                <input ref={detailGalleryRef} type="file" accept="image/*,video/*" multiple style={{ display: 'none' }} onChange={addPhotos} />
              </>
            )}
          </div>
        )}

        {canEdit ? (
          <>
            {/* Title */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryTitle')}</span>
              <input maxLength={LIMIT.name} type="text" value={diaryDetailTitle} onChange={e => setDiaryDetailTitle(e.target.value)} placeholder={tDiary('entryTitlePlaceholder')} style={{ ...INPUT, height: 52 }} />
            </label>

            {/* Work type */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryWorkType')}</span>
              <input maxLength={LIMIT.name} type="text" value={diaryDetailWorkType} onChange={e => setDiaryDetailWorkType(e.target.value)} placeholder={tDiary('entryWorkTypePlaceholder')} style={{ ...INPUT, height: 52 }} />
            </label>

            {/* Body */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--m-ink)' }}>{tDiary('entryText')}</span>
              <textarea maxLength={LIMIT.long} value={diaryDetailBody} onChange={e => setDiaryDetailBody(e.target.value)} placeholder={tDiary('entryBodyPlaceholder')} rows={3}
                style={{ ...INPUT, height: 88, padding: '14px', resize: 'none' }} />
            </label>

            {/* Public toggle — owner only, same position as create sheet */}
            {seesOwner && (
            <button type="button" onClickCapture={ownerOnly} onClick={() => setDiaryDetailIsPublic(v => !v)}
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
                style={{ ...INPUT, height: 72, padding: '14px', resize: 'none' }} />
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
      </Sheet>

      <ConfirmModal
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={confirmDelete?.photoId ? () => deletePhoto(confirmDelete.photoId) : async () => { await onDelete(entry.id); onClose(); }}
        title={confirmDelete?.photoId ? t('invoiceDeleteImage') : tDiary('deleteEntry')}
        message={<>
          {entry.title && <><b>{entry.title}</b><br /></>}
          {confirmDelete?.photoId ? t('deleteAttachmentConfirm') : tDiary('deleteConfirm')}
        </>}
      />

      {lightboxDiary && (
        <Lightbox
          media={lightboxDiary.photos.map(p => ({ url: p.drive_view_url, thumbnail_url: p.thumbnail_url, mime_type: p.mime_type }))}
          startIndex={lightboxDiary.startIndex}
          onClose={() => setLightboxDiary(null)}
        />
      )}
    </>
  );
}
