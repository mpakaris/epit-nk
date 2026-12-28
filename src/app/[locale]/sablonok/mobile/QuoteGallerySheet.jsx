'use client';

import { useState, useEffect, useRef } from 'react';
import Sheet from '@/components/mobile/Sheet';
import { apiFetch } from '@/lib/apiFetch';
import { markUploadFailed, trackUpload } from '@/lib/uploadStatus';
import useConfirmDelete from '@/components/mobile/useConfirmDelete';

export function QuoteGallerySheet({ onClose, onStartGenerate, initialError = '', t }) {
  const { askDelete, confirmDialog } = useConfirmDelete();
  const tc = useTranslations('common');
  const [uploads,    setUploads]    = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [uploading,  setUploading]  = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error,      setError]      = useState(initialError);
  const fileInputRef = useRef(null);
  const MAX = 20;
  const MIN = 5;

  useEffect(() => {
    let alive = true;
    async function load() {
      setLoading(true);
      try {
        const res = await apiFetch('/api/uploaded-quotes');
        if (res.ok && alive) { const d = await res.json(); setUploads(d.uploads || []); }
      } finally { if (alive) setLoading(false); }
    }
    load();
    return () => { alive = false; };
  }, []);

  const handleFileChange = async (e) => {
    const fileList = Array.from(e.target.files || []);
    if (!fileList.length) return;
    e.target.value = '';
    setError('');
    const remaining = MAX - uploads.length;
    const toUpload = fileList.slice(0, remaining);
    const ACCEPTED_EXT = /\.(pdf|docx|doc|jpg|jpeg|png|webp)$/i;
    const invalid = toUpload.find(f => !ACCEPTED_EXT.test(f.name || ''));
    if (invalid) { setError(t('offerInvalidType')); return; }
    const tooBig = toUpload.find(f => f.size > 10 * 1024 * 1024);
    if (tooBig) { setError(t('offerFileTooLarge')); return; }
    setUploading(true);
    try {
      const fd = new FormData();
      toUpload.forEach(f => fd.append('file', f));
      const res = await trackUpload(() => apiFetch('/api/uploaded-quotes', { quiet: true, method: 'POST', body: fd }));
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || t('offerUploadError')); }
      const { uploaded, errors } = await res.json();
      if (uploaded?.length) setUploads(prev => [...uploaded, ...prev]);
      if (errors?.length) markUploadFailed();
      if (errors?.length) setError(errors.map(e => `${e.file_name}: ${e.error}`).join('\n'));
    } catch (err) { setError(err.message || t('offerUploadError')); }
    finally { setUploading(false); }
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    try {
      const res = await apiFetch(`/api/uploaded-quotes/${id}`, { method: 'DELETE' });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error); }
      setUploads(prev => prev.filter(u => u.id !== id));
    } catch {}
    setDeletingId(null);
  };

  const canAdd      = uploads.length < MAX && !uploading;
  const canGenerate = uploads.length >= MIN && !uploading;
  const need        = Math.max(0, MIN - uploads.length);

  return (
    <>
    <Sheet
      onClose={onClose}
      title={t('gallerySheetTitle')}
      maxHeight="96svh"
      zIndex={401}
      gap={12}
      footer={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            onClick={() => { setError(''); fileInputRef.current?.click(); }}
            disabled={!canAdd}
            style={{ height: 50, border: 0, borderRadius: 25,
              background: canAdd ? '#1E3A5F' : '#E8E5DF',
              color: canAdd ? '#fff' : '#94A3B8',
              fontSize: 15, fontWeight: 700, cursor: canAdd ? 'pointer' : 'default',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%' }}
          >
            {uploading ? (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"
                  style={{ animation: 'spin 1s linear infinite' }} aria-hidden="true">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                </svg>
                {t('offerUploading')}
              </>
            ) : uploads.length >= MAX ? (
              t('galleryMaxNote')
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
                {t('galleryAddBtn')}
              </>
            )}
          </button>

          {!canGenerate && need > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1, height: 4, borderRadius: 2, background: '#E8E5DF', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${(uploads.length / MIN) * 100}%`,
                  background: '#1E3A5F', borderRadius: 2, transition: 'width 0.3s' }} />
              </div>
              <span style={{ fontSize: 11, color: '#8A8F97', fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 }}>
                {t('galleryMinHint', { need })}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => onStartGenerate(uploads)}
            disabled={!canGenerate}
            style={{ height: 60, border: 0, borderRadius: 30,
              background: canGenerate ? '#15181E' : '#B9B5AA',
              color: '#fff', fontSize: 17, fontWeight: 700,
              cursor: canGenerate ? 'pointer' : 'default', width: '100%' }}
          >
            {t('galleryGenerateBtn')}
          </button>
        </div>
      }
    >
      {/* Info banner */}
      <div style={{ background: '#EEF4FF', borderRadius: 16, padding: '14px 16px' }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: '#1E3A5F', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>
          {t('galleryInfoTitle')}
        </div>
        <p style={{ margin: 0, fontSize: 13, color: '#344D6E', lineHeight: 1.5 }}>
          {t('galleryInfoDesc')}
        </p>
      </div>

      {/* Error */}
      {error && (
        <div style={{ background: '#FDECEC', borderRadius: 10, padding: '10px 14px',
          fontSize: 13, fontWeight: 600, color: '#B71C1C' }}>
          {error}
        </div>
      )}

      {/* Count header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>
          {t('galleryCountLabel', { count: uploads.length })}
        </span>
        <span style={{ fontSize: 11, fontWeight: 600, color: '#8A8F97' }}>
          {t('galleryMaxNote')}
        </span>
      </div>

      {/* Gallery list */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{ height: 56, borderRadius: 14, background: '#F1F1F3',
              animation: 'shimmer 1.4s ease-in-out infinite' }} />
          ))}
        </div>
      ) : uploads.length === 0 ? (
        <div style={{ padding: '32px 0', textAlign: 'center' }}>
          <div style={{ width: 52, height: 52, borderRadius: 26, background: '#F1F1F3',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
            </svg>
          </div>
          <p style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('offerNoUploads')}</p>
          <p style={{ margin: 0, fontSize: 13, color: '#8A8F97' }}>{t('galleryEmptyHint')}</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {uploads.map(u => {
            const isDeleting = deletingId === u.id;
            return (
              <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 10,
                padding: '12px 14px', borderRadius: 14, background: '#fff',
                boxShadow: '0 2px 8px -4px rgba(0,0,0,0.15)' }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: '#EEF4FF',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#1E3A5F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                  </svg>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0E1116',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {u.file_name}
                  </div>
                  {(u.trade || u.file_format) && (
                    <div style={{ marginTop: 3, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {u.trade && (
                        <span style={{ height: 18, padding: '0 7px', borderRadius: 9,
                          background: '#E8E5DF', color: '#5A5F68', fontSize: 10, fontWeight: 700,
                          display: 'inline-flex', alignItems: 'center' }}>
                          {u.trade}
                        </span>
                      )}
                      {u.file_format && u.file_format !== 'pdf_digital' && (
                        <span style={{ height: 18, padding: '0 7px', borderRadius: 9,
                          background: '#FEF3C7', color: '#92400E', fontSize: 10, fontWeight: 700,
                          display: 'inline-flex', alignItems: 'center' }}>
                          {u.file_format === 'pdf_scanned' ? 'scan' : u.file_format === 'image' ? 'kép' : u.file_format}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => askDelete(() => handleDelete(u.id), { message: tc('deleteFileConfirm') })}
                  disabled={isDeleting}
                  aria-label={t('offerDeleteBtn')}
                  style={{ width: 34, height: 34, border: 0, borderRadius: 17,
                    background: '#B71C1C', color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: isDeleting ? 'default' : 'pointer', opacity: isDeleting ? 0.5 : 1,
                    flexShrink: 0 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true">
                    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
                    <path d="M10 11v6M14 11v6"/>
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.doc,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/webp"
        multiple
        onChange={handleFileChange}
        style={{ display: 'none' }}
        aria-hidden="true"
      />
    </Sheet>
    {confirmDialog}
    </>
  );
}
