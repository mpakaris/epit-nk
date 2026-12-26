'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Lightbox from '@/components/Lightbox';
import Sheet from '@/components/mobile/Sheet';
import InvoicePagesTray from '@/components/mobile/InvoicePagesTray';
import { PROJ_BG } from '../projectDetailShared';
import InvoiceItemCard from './InvoiceItemCard';
import useInvoiceUpload from './useInvoiceUpload';

/** Add invoices to a project: by camera, file or hand. 'client' mode takes files only. */
export default function AddInvoiceSheet({ mode, onClose, projectId, rooms, catOptions, hasPremium, guardReadOnly, onError }) {
  const t = useTranslations('projectDetail');
  const tProj2 = useTranslations('projects');
  const router = useRouter();
  const [lightboxPreview, setLightboxPreview] = useState(null); // blob URL
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const {
    invoiceItems, invoicePages, pagesBusy, pagesSeparate, setPagesSeparate, savingInvoices,
    updateInvoiceItem, removeInvoiceItem, handleInvoiceFiles, analyzePages, handleInvoiceSubmit, addManualItem, removePage,
  } = useInvoiceUpload({ projectId, mode, hasPremium, guardReadOnly, onError, onDone: onClose });

  const canSave = !savingInvoices
    && invoiceItems.every(i => {
      if (i.status === 'processing' || i.status === 'pending') return false;
      if (!i.file) return Number(i.qty) > 0 && Number(i.unitPrice) > 0;
      return Number(i.valueHuf) > 0;
    });
  const saveButton = invoiceItems.length > 0 && invoicePages.length === 0 && (
    <button onClick={handleInvoiceSubmit} disabled={!canSave}
      style={{ height: 60, border: 0, borderRadius: 30, background: canSave ? PROJ_BG : '#B9B5AA', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSave ? 'pointer' : 'default' }}>
      {savingInvoices ? '…' : tProj2('saveAll')}
    </button>
  );

  return (
    <>
      {/* Hidden file inputs */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={e => { const files = Array.from(e.target.files); e.target.value = ''; if (files.length) handleInvoiceFiles(files); }} />
      <input ref={galleryRef} type="file" accept="image/*,application/pdf" multiple style={{ display: 'none' }} onChange={e => { const files = Array.from(e.target.files); e.target.value = ''; if (files.length) handleInvoiceFiles(files); }} />

      <Sheet onClose={onClose} ariaLabel={t('addInvoice')} maxHeight="94svh" title={t('addInvoice')} footer={saveButton}>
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
                  <button onClick={() => router.push('/elofizetes')} style={{ height: 32, padding: '0 14px', border: 'none', borderRadius: 16, background: PROJ_BG, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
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
                onRemove={removePage}
                onAnalyze={analyzePages}
                useAi={hasPremium}
                separate={pagesSeparate}
                onSeparate={setPagesSeparate}
              />
          )}
          {invoiceItems.length === 0 && invoicePages.length === 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {mode === 'project' && (
                <button onClick={() => cameraRef.current?.click()} style={{ width: '100%', height: 56, border: 0, borderRadius: 24, background: PROJ_BG, color: '#fff', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2zM12 17a4 4 0 100-8 4 4 0 000 8z"/></svg>
                  {tProj2('uploadCamera')}
                </button>
              )}
              <button onClick={() => galleryRef.current?.click()} style={{ width: '100%', height: 56, border: 0, borderRadius: 24, background: mode === 'client' ? PROJ_BG : '#E3E7EE', color: mode === 'client' ? '#fff' : PROJ_BG, fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 9h6M9 15h6M9 12h6"/></svg>
                {tProj2('uploadFile')}
              </button>
              {mode === 'project' && (
                <button onClick={addManualItem} style={{ width: '100%', height: 56, border: 0, borderRadius: 24, background: 'rgba(38,50,72,0.08)', color: 'var(--m-ink)', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  {tProj2('manualEntry')}
                </button>
              )}
            </div>
          )}

          {/* Invoice items */}
          {invoiceItems.map((item, idx) => (
            <InvoiceItemCard key={item.localId} item={item} first={idx === 0} rooms={rooms} catOptions={catOptions}
              onChange={changes => updateInvoiceItem(item.localId, changes)} onRemove={() => removeInvoiceItem(item.localId)} onPreview={setLightboxPreview} />
          ))}
      </Sheet>

      {lightboxPreview && (
        <Lightbox
          media={[{ url: lightboxPreview, alt: '' }]}
          startIndex={0}
          onClose={() => setLightboxPreview(null)}
        />
      )}
    </>
  );
}
