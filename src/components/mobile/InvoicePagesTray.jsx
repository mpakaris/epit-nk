'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { Trash2 } from 'lucide-react';
import { MAX_INVOICE_PAGES } from '@/lib/invoiceGroups';

// The object URL lives and dies with the effect, so it is never revoked while the image needs it
function Thumb({ file, alt }) {
  const ref = useRef(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} alt={alt} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', display: 'block' }} />;
}

export function PageThumbs({ files, onRemove }) {
  const t = useTranslations('invoicePages');
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {files.map((file, i) => (
        <div key={`${file.name}-${file.size}-${file.lastModified}-${i}`} style={{ position: 'relative', width: 88, height: 116, borderRadius: 14, overflow: 'hidden', background: 'var(--m-sheet-btn)' }}>
          <Thumb file={file} alt={t('page', { n: i + 1 })} />
          {onRemove && (
            <button type="button" onClick={() => onRemove(i)} aria-label={t('remove', { n: i + 1 })} style={{ position: 'absolute', top: 0, right: 0, width: 44, height: 44, border: 0, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-end', padding: 4 }}>
              <span style={{ width: 26, height: 26, borderRadius: 13, background: 'var(--m-ink)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, lineHeight: 1 }}>×</span>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

const button = { flex: 1, minWidth: 0, minHeight: 52, padding: '0 4px', border: 0, borderRadius: 26, fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer' };

/**
 * The photos of an invoice before analysis: add pages one by one, then analyse them together.
 * `separate` is only offered without AI, which otherwise decides it.
 */
export default function InvoicePagesTray({ files, onAdd, onRemove, onAnalyze, useAi, separate, onSeparate, onDiscard, discardLabel }) {
  const t = useTranslations('invoicePages');
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const full = files.length >= MAX_INVOICE_PAGES;
  const pick = (e) => { const list = Array.from(e.target.files || []); e.target.value = ''; if (list.length) onAdd(list); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <PageThumbs files={files} onRemove={onRemove} />
      <span style={{ fontSize: 13, color: 'var(--m-neutral-text)' }}>{full ? t('full', { max: MAX_INVOICE_PAGES }) : t('hint', { max: MAX_INVOICE_PAGES })}</span>

      {!useAi && files.length > 1 && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 15, fontWeight: 600 }}>
          <input type="checkbox" checked={separate} onChange={e => onSeparate(e.target.checked)} style={{ width: 22, height: 22 }} />
          {t('separate')}
        </label>
      )}

      {/* One row: add from camera, add from gallery, go on */}
      <div style={{ display: 'flex', gap: 8 }}>
        {onDiscard && (
          <button type="button" aria-label={discardLabel} onClick={onDiscard} style={{ ...button, flex: '0 0 52px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--m-danger)', color: '#fff' }}>
            <Trash2 size={22} aria-hidden="true" />
          </button>
        )}
        {!full && <button type="button" style={{ ...button, background: 'var(--m-card)', color: 'var(--m-ink)' }} onClick={() => cameraRef.current?.click()}>{t('addPage')}</button>}
        {!full && <button type="button" style={{ ...button, background: 'var(--m-card)', color: 'var(--m-ink)' }} onClick={() => galleryRef.current?.click()}>{t('gallery')}</button>}
        {files.length > 0 && <button type="button" style={{ ...button, background: 'var(--m-ink)', color: '#fff' }} onClick={onAnalyze}>{useAi ? t('analyze') : t('continue')}</button>}
      </div>

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={pick} />
      <input ref={galleryRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={pick} />
    </div>
  );
}
