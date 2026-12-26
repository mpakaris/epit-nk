'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { formatDate, formatMoney } from '@/lib/constants';
import { apiFetch } from '@/lib/apiFetch';
import { invoiceFileSrc } from '@/lib/invoiceFile';
import { LIMIT } from '@/lib/textLimits';
import Lightbox from '@/components/Lightbox';
import Sheet from '@/components/mobile/Sheet';
import { ConfirmModal } from '@/components/Modal';
import { PROJ_BG } from '../projectDetailShared';

const CAT_LABEL_KEY = { material: 'catMaterial', labour: 'catLabour', equipment: 'catTools', delivery: 'catDelivery', parking: 'catParking', other: 'catOther' };

/** View, edit, approve or delete one invoice. Mount it with key={invoice.id}: the form starts from the invoice. */
export default function InvoiceDetailSheet({ initialInvoice, onClose, project, rooms, catOptions, isClosed, isOwner, isKollektivOwner, isMember, seesOwner, ownerOnly, othersOnly, handleResponse, onDelete, onSend, onError }) {
  const t = useTranslations('projectDetail');
  const tProj = useTranslations('projects');
  const { currentUser, userCurrency, refreshSupabaseData } = useApp();
  const [inv, setInv] = useState(initialInvoice); // status and image change while open
  const [invDetailDesc, setInvDetailDesc] = useState(initialInvoice.description || '');
  const [invDetailCat, setInvDetailCat] = useState(initialInvoice.category || 'material');
  const [invDetailValueHuf, setInvDetailValueHuf] = useState(String(initialInvoice.value_huf || ''));
  const [invDetailRoomId, setInvDetailRoomId] = useState(initialInvoice.room_id || '');
  const [savingInvDetail, setSavingInvDetail] = useState(false);
  const [deletingInvImage, setDeletingInvImage] = useState(false);
  const [approvingInvoiceId, setApprovingInvoiceId] = useState(null);
  const [togglingInvStatusId, setTogglingInvStatusId] = useState(null);
  const [lightboxInv, setLightboxInv] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null); // 'invoice' | 'image'
  const canEdit = !isClosed && ((isOwner || isKollektivOwner) || inv.uploaded_by === currentUser?.id);

  const handleSaveInvDetail = async () => {
    setSavingInvDetail(true);
    try {
      const res = await apiFetch(`/api/invoices/${inv.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: invDetailDesc.trim() || null, category: invDetailCat, value_huf: Math.round(Number(invDetailValueHuf)) || inv.value_huf, room_id: invDetailRoomId || null }),
      });
      setSavingInvDetail(false);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        onError(error || t('saveError'));
        return;
      }
      refreshSupabaseData?.();
      onClose();
    } finally {
      setSavingInvDetail(false);
    }
  };

  const handleDeleteInvImage = async () => {
    if (deletingInvImage) return;
    setDeletingInvImage(true);
    try {
      const res = await apiFetch(`/api/invoices/${inv.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_url: null, storage_path: null }),
      });
      setDeletingInvImage(false);
      if (!res.ok) {
        const { absorbed, error } = await handleResponse(res);
        if (absorbed) return;
        onError(error || t('saveError'));
        return;
      }
      setInv(prev => ({ ...prev, image_url: null, storage_path: null }));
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
        onError(error || t('saveError'));
        return;
      }
      refreshSupabaseData?.();
      onClose();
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
      setInv(prev => ({ ...prev, invoice_status: nextStatus }));
    } finally {
      setTogglingInvStatusId(null);
    }
  };

  const ownPending = isMember && inv.is_approved === false && inv.uploaded_by === currentUser?.id;
  const toApprove = seesOwner && inv.is_approved === false;
  const editable = (canEdit || (isMember && !isClosed)) && inv.is_approved !== false; // no actions while approval is pending
  const actions = (ownPending || toApprove || editable) && (
    <>
      {ownPending && (
        <button onClick={() => setConfirmDelete('invoice')} aria-label={t('deleteInvoice')}
          style={{ width: '100%', height: 52, border: 0, borderRadius: 26, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', fontSize: 14, fontWeight: 700 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
          {t('deleteInvoice')}
        </button>
      )}
      {toApprove && (
        <div onClickCapture={ownerOnly} style={{ display: 'flex', gap: 10 }}>
          {!(isMember && inv.uploaded_by === currentUser?.id) && <button onClick={() => setConfirmDelete('invoice')} aria-label={t('deleteInvoice')}
            style={{ flex: 2, height: 52, border: 0, borderRadius: 26, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
          </button>}
          <button onClick={() => handleApproveInvoice(inv.id)} disabled={approvingInvoiceId === inv.id}
            style={{ flex: 10, height: 52, border: 0, borderRadius: 26, background: approvingInvoiceId === inv.id ? '#B9B5AA' : '#059669', color: '#fff', fontSize: 15, fontWeight: 700, cursor: approvingInvoiceId === inv.id ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            {approvingInvoiceId === inv.id ? '…' : t('approveInvoiceBtn')}
          </button>
        </div>
      )}
      {editable && (
        <div onClickCapture={othersOnly(inv.uploaded_by)} style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setConfirmDelete('invoice')} aria-label={t('deleteInvoice')}
            style={{ flex: 2, height: 56, border: 0, borderRadius: 28, background: '#FDECEC', color: '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>
          </button>
          <button onClick={handleSaveInvDetail} disabled={savingInvDetail}
            style={{ flex: 8, height: 56, border: 0, borderRadius: 28, background: savingInvDetail ? '#B9B5AA' : PROJ_BG, color: '#fff', fontSize: 15, fontWeight: 700, cursor: savingInvDetail ? 'default' : 'pointer' }}>
            {savingInvDetail ? '…' : t('costTargetSave')}
          </button>
          {seesOwner && !isClosed && (
            <button onClickCapture={ownerOnly} onClick={() => { onSend(inv); onClose(); }}
              style={{ flex: 2, height: 56, border: 0, borderRadius: 28, background: inv.sent_to_client_at ? '#E3E7EE' : '#263248', color: inv.sent_to_client_at ? PROJ_BG : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>
            </button>
          )}
        </div>
      )}
    </>
  );

  return (
    <>
      <Sheet onClose={() => onClose()} ariaLabel={t('invoiceDetailTitle')} maxHeight="94svh" title={t('invoiceDetailTitle')} footer={actions}>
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
        {inv.is_approved !== false && seesOwner && (
          <div onClickCapture={othersOnly(inv.uploaded_by)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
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
                <button onClick={() => setConfirmDelete('image')} disabled={deletingInvImage} aria-label={t('invoiceDeleteImage')}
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
            {catOptions.map(c => {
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

        {ownPending && (
          <div style={{ padding: '10px 14px', borderRadius: 12, background: '#FEF3C7', color: '#92400E', fontSize: 13, fontWeight: 600 }}>
            {t('memberInvoiceHint')}
          </div>
        )}
      </Sheet>

      <ConfirmModal
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={confirmDelete === 'image' ? handleDeleteInvImage : async () => { await onDelete(inv.id); onClose(); }}
        title={confirmDelete === 'image' ? t('invoiceDeleteImage') : t('deleteInvoice')}
        message={<>
          <b>{[inv.description, formatMoney(Number(inv.value_huf || 0), userCurrency)].filter(Boolean).join(' · ')}</b><br />
          {confirmDelete === 'image' ? t('deleteAttachmentConfirm') : t('deleteInvoiceConfirm')}
        </>}
      />

      {lightboxInv && (
        <Lightbox
          media={[{ url: invoiceFileSrc(lightboxInv.image_url, lightboxInv.id), alt: lightboxInv.description || '' }]}
          startIndex={0}
          onClose={() => setLightboxInv(null)}
        />
      )}
    </>
  );
}
