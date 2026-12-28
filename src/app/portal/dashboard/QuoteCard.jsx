'use client';

import { useState } from 'react';
import { Loader2, CheckCircle2, XCircle, ChevronDown, ChevronUp, FileDown, FileText, Building2 } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { BRAND, FONT, ACCENT, fmtMoney, fmtDate, DocTypeBadge } from './portalShared';
import { ThreadView } from './PortalPieces';
import { formatQuantity } from '@/lib/constants';

// entry sort order: material → labour → transport → equipment → other
export const ENTRY_ORDER = { material: 0, labour: 1, transport: 2, equipment: 3, other: 4 };

// A draft the client can see is one the contractor is working on again
export const QUOTE_LEFT = { draft: '#3b82f6', sent: '#f59e0b', accepted: '#22c55e', rejected: '#ef4444' };

export const STATUS_PILL = {
  draft:    { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  sent:     { bg: '#fffbeb', color: '#a16207', border: '#fde68a' },
  accepted: { bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' },
  rejected: { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' },
};

export const TYPE_BADGE = {
  material:  { bg: '#eff6ff', color: '#1d4ed8' },
  labour:    { bg: '#f0fdf4', color: '#166534' },
  equipment: { bg: '#fffbeb', color: '#854d0e' },
  transport: { bg: '#faf5ff', color: '#7e22ce' },
  other:     { bg: '#f1f5f9', color: '#475569' },
};

export function StatusPill({ status, i }) {
  const statusLabel = { sent: i.statusSent, accepted: i.statusAccepted, rejected: i.statusRejected, draft: i.statusDraft };
  const pill = STATUS_PILL[status] || STATUS_PILL.sent;
  const dot = QUOTE_LEFT[status] || '#94a3b8';
  return (
    <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.15rem 0.6rem', borderRadius: 99, background: pill.bg, color: pill.color, border: `1px solid ${pill.border}`, display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: dot, flexShrink: 0 }} />
      {statusLabel[status] || status}
    </span>
  );
}

export function ActionModal({ title, children, onClose }) {
  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 600 }} />
      <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', zIndex: 601, width: 'min(440px, 92vw)', background: '#fff', borderRadius: 18, boxShadow: '0 24px 60px rgba(0,0,0,0.18)', padding: '1.6rem', fontFamily: FONT }}>
        <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 800, color: BRAND }}>{title}</h3>
        {children}
      </div>
    </>
  );
}

export function QuoteCard({ quote, thread, onRespond, onQuestionSent, termsPdfUrl, termsPdfName, contractorName, i, locale }) {
  const [open, setOpen]       = useState(false);
  const [modal, setModal]     = useState(null);
  const [comment, setComment] = useState('');
  const [responding, setResponding] = useState(false);
  const [questionDone, setQuestionDone] = useState(false);
  const [respondError, setRespondError] = useState('');
  const [downloading, setDownloading]   = useState(false);
  const [downloadErr,  setDownloadErr]  = useState('');

  const allEntries = quote.entries || [];
  const sections   = quote.sections || [];

  // Sort entries: material → labour → transport → equipment → other
  const sortedFlat = [...allEntries].sort((a, b) =>
    (ENTRY_ORDER[a.entry_type] ?? 4) - (ENTRY_ORDER[b.entry_type] ?? 4)
  );
  // Group by type
  const entryGroups = [];
  const seen = {};
  for (const e of sortedFlat) {
    const t = e.entry_type || 'other';
    if (!seen[t]) { seen[t] = []; entryGroups.push({ type: t, entries: seen[t] }); }
    seen[t].push(e);
  }

  const net     = allEntries.reduce((s, e) => s + Number(e.amount_huf || 0), 0);
  const taxRate = Number(quote.tax_percent ?? 27);
  const tax     = Math.round(net * taxRate / 100);
  const gross   = net + tax;
  const canRespond = quote.status === 'sent' && !!onRespond;
  const leftColor  = QUOTE_LEFT[quote.status] || '#e2e8f0';

  const closeModal = () => { setModal(null); setComment(''); setRespondError(''); setQuestionDone(false); };
  const openModal  = (t) => { setComment(''); setRespondError(''); setModal(t); };

  const doRespond = async (action) => {
    setResponding(true); setRespondError('');
    try {
      await onRespond(quote.id, action, comment);
      if (action === 'question') {
        setQuestionDone(true);
        if (onQuestionSent) onQuestionSent(quote.id, comment.trim());
        setTimeout(closeModal, 2000);
      } else closeModal();
    } catch (e) {
      setRespondError(e.message || i.errGeneric);
    } finally { setResponding(false); }
  };

  const handlePdf = async () => {
    setDownloading(true); setDownloadErr('');
    try {
      const res = await fetch(`/api/portal/quotes/${quote.id}/pdf`);
      if (!res.ok) throw new Error('PDF generation failed');
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = res.headers.get('content-disposition')?.match(/filename="(.+)"/)?.[1] || `Offer_${quote.title}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setDownloadErr(e.message);
    } finally { setDownloading(false); }
  };

  const typeLabel = { material: i.typeMaterial, labour: i.typeLabour, transport: i.typeTransport, equipment: i.typeEquipment, other: i.typeOther };
  const btnBase = { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', padding: '0.55rem 1rem', borderRadius: 10, fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', fontFamily: FONT, border: '1.5px solid', transition: 'opacity 0.15s' };

  return (
    <>
      <div style={{ background: '#fff', borderRadius: 18, borderLeft: `4px solid ${leftColor}`, boxShadow: 'inset 0 1px 0 #fff, 0 10px 24px -8px rgba(0,0,0,0.5), 0 2px 6px -1px rgba(0,0,0,0.2)', overflow: 'hidden' }}>
        <div style={{ padding: '1rem 1.15rem' }}>

          {/* Row 1: badges + gross */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.55rem', flexWrap: 'wrap' }}>
            <DocTypeBadge type="offer" i={i} />
            <StatusPill status={quote.status} i={i} />
            <div style={{ flex: 1 }} />
            <span style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: '1rem', color: BRAND, flexShrink: 0 }}>
              {fmtMoney(gross)}
            </span>
          </div>

          {/* Title */}
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: BRAND, margin: '0 0 0.3rem', lineHeight: 1.25 }}>
            {quote.title}
          </h3>

          {/* Meta */}
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.75rem' }}>
            {contractorName && <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}><Building2 size={12} />{contractorName}</span>}
            {quote.created_at && <span>📅 {fmtDate(quote.created_at, locale)}</span>}
            {quote.work_type  && <span>🔨 {quote.work_type}</span>}
            {quote.location   && <span>📍 {quote.location}</span>}
            {allEntries.length > 0 && <span style={{ marginLeft: 'auto', color: '#94a3b8' }}>{allEntries.length} {i.itemCountUnit}</span>}
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {allEntries.length > 0 && (
              <button onClick={() => setOpen(v => !v)}
                style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', padding: '0.4rem 0.8rem', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600, color: '#475569', fontFamily: FONT }}>
                {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                {open ? i.hideDetails : i.showDetails}
              </button>
            )}
            <button onClick={handlePdf} disabled={downloading}
              style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', padding: '0.4rem 0.8rem', borderRadius: 8, background: downloading ? '#f1f5f9' : '#eff6ff', border: '1px solid #bfdbfe', cursor: downloading ? 'default' : 'pointer', fontSize: '0.8rem', fontWeight: 700, color: downloading ? '#94a3b8' : '#1d4ed8', fontFamily: FONT }}>
              {downloading ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <FileDown size={13} />}
              {i.downloadPdf}
            </button>
            {termsPdfUrl && (
              <a href={termsPdfUrl} target="_blank" rel="noopener noreferrer"
                style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', padding: '0.4rem 0.8rem', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', textDecoration: 'none', fontSize: '0.8rem', fontWeight: 600, color: '#475569' }}>
                <FileText size={13} /> {termsPdfName || i.downloadTerms}
              </a>
            )}
          </div>

          {downloadErr && <p style={{ margin: '0.5rem 0 0', fontSize: '0.78rem', color: '#dc2626' }}>{downloadErr}</p>}

          {/* Respond actions (only when sent) */}
          {canRespond && (
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.65rem', paddingTop: '0.65rem', borderTop: '1px solid #f1f5f9' }}>
              <button onClick={() => openModal('question')}
                style={{ ...btnBase, flex: '1 1 auto', background: '#eff6ff', borderColor: '#bfdbfe', color: '#1d4ed8' }}>
                {i.questionBtn}
              </button>
              <button onClick={() => openModal('reject')}
                style={{ ...btnBase, flex: '1 1 auto', background: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c' }}>
                <XCircle size={14} /> {i.rejectBtn}
              </button>
              <button onClick={() => openModal('accept')}
                style={{ ...btnBase, flex: '1 1 auto', background: '#f0fdf4', borderColor: '#bbf7d0', color: '#15803d' }}>
                <CheckCircle2 size={14} /> {i.acceptBtn}
              </button>
            </div>
          )}
        </div>

        {/* Expanded entries */}
        {open && allEntries.length > 0 && (
          <div style={{ borderTop: '1px solid #f1f5f9', padding: '0.85rem 1.15rem' }}>
            {/* Sections take priority over flat grouping */}
            {sections.length > 0 ? (
              sections.map(s => {
                const sortedSectionEntries = [...(s.entries || [])].sort((a, b) =>
                  (ENTRY_ORDER[a.entry_type] ?? 4) - (ENTRY_ORDER[b.entry_type] ?? 4)
                );
                return (
                  <div key={s.id} style={{ marginBottom: '0.9rem' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.3rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      🏠 {s.name}
                      {s.size_m2 && <span style={{ fontWeight: 400, textTransform: 'none' }}>{s.size_m2} m²</span>}
                    </div>
                    {sortedSectionEntries.map((e, idx) => (
                      <EntryRow key={e.id} entry={e} isLast={idx === sortedSectionEntries.length - 1} i={i} typeLabel={typeLabel} />
                    ))}
                  </div>
                );
              })
            ) : (
              entryGroups.map(({ type, entries }) => (
                <div key={type} style={{ marginBottom: '0.9rem' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#94a3b8', marginBottom: '0.35rem', paddingBottom: '0.25rem', borderBottom: '1px solid #f1f5f9' }}>
                    {typeLabel[type] || type}
                  </div>
                  {entries.map((e, idx) => (
                    <EntryRow key={e.id} entry={e} isLast={idx === entries.length - 1} i={i} typeLabel={typeLabel} />
                  ))}
                </div>
              ))
            )}

            {/* Totals */}
            <div style={{ borderTop: '2px solid #f1f5f9', paddingTop: '0.65rem', marginTop: '0.25rem' }}>
              {taxRate > 0 && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.825rem', color: '#64748b', marginBottom: '0.3rem' }}>
                    <span>{i.netLabel}</span>
                    <span style={{ fontFamily: 'monospace' }}>{fmtMoney(net)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.825rem', color: '#64748b', marginBottom: '0.5rem' }}>
                    <span>{i.vatLabel} {taxRate}%</span>
                    <span style={{ fontFamily: 'monospace' }}>{fmtMoney(tax)}</span>
                  </div>
                </>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1rem', fontWeight: 900, color: BRAND }}>
                <span>{i.grossLabel}</span>
                <span style={{ fontFamily: 'monospace' }}>{fmtMoney(gross)}</span>
              </div>
            </div>
          </div>
        )}

      {/* Thread conversation (if the client has had a conversation about this quote) */}
      {thread && <ThreadView thread={thread} i={i} />}
      </div>

      {/* Modals */}
      {modal === 'accept' && (
        <ActionModal title={i.acceptTitle} onClose={closeModal}>
          <p style={{ fontSize: '0.9rem', color: '#475569', lineHeight: 1.65, margin: '0 0 1rem' }}>
            {i.acceptConfirm}<br /><strong style={{ color: BRAND }}>{quote.title}</strong><br />
            <span style={{ fontFamily: 'monospace', fontWeight: 800 }}>{fmtMoney(gross)}</span>
          </p>
          <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: '0 0 0.75rem' }}>{i.acceptNote}</p>
          <label style={{ fontSize: '0.8rem', fontWeight: 700, color: BRAND, display: 'block', marginBottom: '0.4rem' }}>{i.acceptCommentLabel}</label>
          <textarea maxLength={LIMIT.text} value={comment} onChange={e => setComment(e.target.value)} placeholder={i.acceptCommentPh} rows={2}
            style={{ width: '100%', boxSizing: 'border-box', border: '1.5px solid #e2e8f0', borderRadius: 10, padding: '0.65rem 0.85rem', fontSize: '0.875rem', fontFamily: FONT, resize: 'vertical', outline: 'none', marginBottom: '1.25rem' }} />
          {respondError && <p style={{ margin: '-0.75rem 0 1rem', fontSize: '0.825rem', color: '#dc2626' }}>{respondError}</p>}
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
            <button type="button" onClick={closeModal} style={{ padding: '0.55rem 1rem', borderRadius: 10, background: '#f1f5f9', border: '1px solid #e2e8f0', color: '#475569', cursor: 'pointer', fontFamily: FONT, fontWeight: 700 }}>{i.cancelBtn}</button>
            <button type="button" onClick={() => doRespond('accepted')} disabled={responding}
              style={{ padding: '0.55rem 1rem', borderRadius: 10, background: '#16a34a', border: '1px solid #16a34a', color: '#fff', cursor: 'pointer', fontFamily: FONT, fontWeight: 700, opacity: responding ? 0.7 : 1, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              {responding ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <CheckCircle2 size={14} />}
              {i.confirmAcceptBtn}
            </button>
          </div>
        </ActionModal>
      )}
      {modal === 'reject' && (
        <ActionModal title={i.rejectTitle} onClose={closeModal}>
          <p style={{ fontSize: '0.875rem', color: '#475569', margin: '0 0 0.75rem' }}>
            {i.rejectDesc} <strong style={{ color: BRAND }}>{quote.title}</strong>
          </p>
          <label style={{ fontSize: '0.8rem', fontWeight: 700, color: BRAND, display: 'block', marginBottom: '0.4rem' }}>{i.rejectReasonLabel}</label>
          <textarea maxLength={LIMIT.text} value={comment} onChange={e => setComment(e.target.value)} placeholder={i.rejectPh} rows={3}
            style={{ width: '100%', boxSizing: 'border-box', border: '1.5px solid #e2e8f0', borderRadius: 10, padding: '0.65rem 0.85rem', fontSize: '0.875rem', fontFamily: FONT, resize: 'vertical', outline: 'none', marginBottom: comment.trim().length > 0 && comment.trim().length < 10 ? '0.4rem' : '1.25rem' }} />
          {comment.trim().length > 0 && comment.trim().length < 10 && <p style={{ margin: '0 0 1rem', fontSize: '0.775rem', color: '#94a3b8' }}>{i.rejectMinHint}</p>}
          {respondError && <p style={{ margin: '-0.5rem 0 1rem', fontSize: '0.825rem', color: '#dc2626' }}>{respondError}</p>}
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
            <button type="button" onClick={closeModal} style={{ padding: '0.55rem 1rem', borderRadius: 10, background: '#f1f5f9', border: '1px solid #e2e8f0', color: '#475569', cursor: 'pointer', fontFamily: FONT, fontWeight: 700 }}>{i.cancelBtn}</button>
            <button type="button" onClick={() => doRespond('rejected')} disabled={responding || comment.trim().length < 10}
              style={{ padding: '0.55rem 1rem', borderRadius: 10, background: '#dc2626', border: '1px solid #dc2626', color: '#fff', cursor: 'pointer', fontFamily: FONT, fontWeight: 700, opacity: responding || comment.trim().length < 10 ? 0.7 : 1, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              {responding ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <XCircle size={14} />}
              {i.confirmRejectBtn}
            </button>
          </div>
        </ActionModal>
      )}
      {modal === 'question' && (
        <ActionModal title={questionDone ? i.questionSentConfirm : i.questionTitle} onClose={closeModal}>
          {questionDone ? (
            <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>✅</div>
              <p style={{ color: '#15803d', fontWeight: 700, margin: 0 }}>{i.questionSentConfirm}</p>
            </div>
          ) : (
            <>
              <p style={{ fontSize: '0.875rem', color: '#475569', margin: '0 0 0.75rem' }}>{i.questionDesc}</p>
              <textarea maxLength={LIMIT.text} autoFocus value={comment} onChange={e => setComment(e.target.value)} placeholder={i.questionPh} rows={4}
                style={{ width: '100%', boxSizing: 'border-box', border: '1.5px solid #e2e8f0', borderRadius: 10, padding: '0.65rem 0.85rem', fontSize: '0.875rem', fontFamily: FONT, resize: 'vertical', outline: 'none', marginBottom: comment.trim().length > 0 && comment.trim().length < 10 ? '0.4rem' : '1.25rem' }} />
              {comment.trim().length > 0 && comment.trim().length < 10 && <p style={{ margin: '0 0 1rem', fontSize: '0.775rem', color: '#94a3b8' }}>{i.questionMinHint}</p>}
              {respondError && <p style={{ margin: '-0.5rem 0 1rem', fontSize: '0.825rem', color: '#dc2626' }}>{respondError}</p>}
              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
                <button type="button" onClick={closeModal} style={{ padding: '0.55rem 1rem', borderRadius: 10, background: '#f1f5f9', border: '1px solid #e2e8f0', color: '#475569', cursor: 'pointer', fontFamily: FONT, fontWeight: 700 }}>{i.cancelBtn}</button>
                <button type="button" onClick={() => doRespond('question')} disabled={responding || comment.trim().length < 10}
                  style={{ padding: '0.55rem 1rem', borderRadius: 10, background: ACCENT, border: `1px solid ${ACCENT}`, color: '#fff', cursor: comment.trim().length < 10 ? 'not-allowed' : 'pointer', fontFamily: FONT, fontWeight: 700, opacity: responding || comment.trim().length < 10 ? 0.6 : 1, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  {responding ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : '📨'}
                  {i.sendMessageBtn}
                </button>
              </div>
            </>
          )}
        </ActionModal>
      )}
    </>
  );
}

export function EntryRow({ entry, isLast, i, typeLabel }) {
  const tb = TYPE_BADGE[entry.entry_type] || TYPE_BADGE.other;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.4rem 0', borderBottom: isLast ? 'none' : '1px solid #f8fafc' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.62rem', fontWeight: 700, padding: '0.08rem 0.4rem', borderRadius: 99, background: tb.bg, color: tb.color, whiteSpace: 'nowrap' }}>
            {typeLabel[entry.entry_type] || entry.entry_type}
          </span>
          <span style={{ fontSize: '0.875rem', fontWeight: 600, color: BRAND }}>{entry.work_description}</span>
        </div>
        {(entry.quantity != null || entry.unit_price) && (
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', paddingLeft: '0.1rem' }}>
            {entry.quantity != null && entry.unit ? `${formatQuantity(entry.quantity)} ${entry.unit}` : ''}
            {entry.unit_price ? ` × ${Number(entry.unit_price).toLocaleString('hu-HU')} Ft` : ''}
          </div>
        )}
      </div>
      <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.875rem', color: BRAND, whiteSpace: 'nowrap', paddingTop: '0.15rem' }}>
        {fmtMoney(entry.amount_huf)}
      </div>
    </div>
  );
}
