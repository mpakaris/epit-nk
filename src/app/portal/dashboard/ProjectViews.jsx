'use client';

import { Building2, ArrowLeft, FileDown } from 'lucide-react';
import { useState } from 'react';
import Lightbox from '@/components/Lightbox';
import { BRAND, ACCENT, fmtDate, DocTypeBadge, FONT, fmtMoney } from './portalShared';
import { PhotoGrid } from './PortalPieces';
import { QuoteCard } from './QuoteCard';

export const ACTIVE_STATUSES = new Set(['active', 'in_progress', 'in-progress']);

export function ProjectStatusPill({ status, i }) {
  const isActive = ACTIVE_STATUSES.has(status);
  return (
    <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.15rem 0.6rem', borderRadius: 99, background: isActive ? '#eff6ff' : '#f1f5f9', color: isActive ? '#1d4ed8' : '#64748b', border: `1px solid ${isActive ? '#bfdbfe' : '#e2e8f0'}`, flexShrink: 0 }}>
      {isActive ? i.projectActive : i.projectClosed}
    </span>
  );
}

export function ProjectListCard({ project, onSelect, contractorName, i, locale }) {
  const isActive   = ACTIVE_STATUSES.has(project.status);
  const leftColor  = isActive ? '#3b82f6' : '#94a3b8';
  const sharedCount = (project.quotes?.length || 0) + (project.invoices?.length || 0) +
    (project.labourEntries?.length || 0) + (project.media?.length || 0) + (project.diaryEntries?.length || 0);
  const pendingQuote = (project.quotes || []).find(q => q.status === 'sent');

  return (
    <div onClick={() => onSelect(project)}
      style={{ background: '#fff', borderRadius: 18, borderLeft: `4px solid ${leftColor}`, boxShadow: 'inset 0 1px 0 #fff, 0 10px 24px -8px rgba(0,0,0,0.5), 0 2px 6px -1px rgba(0,0,0,0.2)', padding: '1rem 1.15rem', cursor: 'pointer', transition: 'box-shadow 0.15s' }}
      onMouseEnter={e => e.currentTarget.style.boxShadow = 'inset 0 1px 0 #fff, 0 16px 32px -8px rgba(0,0,0,0.6), 0 3px 8px -1px rgba(0,0,0,0.25)'}
      onMouseLeave={e => e.currentTarget.style.boxShadow = 'inset 0 1px 0 #fff, 0 10px 24px -8px rgba(0,0,0,0.5), 0 2px 6px -1px rgba(0,0,0,0.2)'}
    >
      {/* Row 1: badges */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.55rem', flexWrap: 'wrap' }}>
        <DocTypeBadge type="project" i={i} />
        <ProjectStatusPill status={project.status} i={i} />
        {pendingQuote && (
          <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: 99, background: '#fffbeb', color: '#a16207', border: '1px solid #fde68a', flexShrink: 0 }}>
            ⏳ {i.statusSent}
          </span>
        )}
        {sharedCount > 0 && (
          <span style={{ marginLeft: 'auto', fontSize: '0.72rem', fontWeight: 700, color: ACCENT, background: '#eff6ff', padding: '0.1rem 0.5rem', borderRadius: 99, border: '1px solid #bfdbfe', flexShrink: 0 }}>
            {i.sharedItemsCount.replace('{n}', sharedCount)}
          </span>
        )}
      </div>

      {/* Title */}
      <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: BRAND, margin: '0 0 0.3rem', lineHeight: 1.25 }}>
        {project.name}
      </h3>
      {project.description && (
        <p style={{ fontSize: '0.83rem', color: '#64748b', margin: '0 0 0.3rem', lineHeight: 1.5 }}>{project.description}</p>
      )}

      {/* Meta */}
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', fontSize: '0.8rem', color: '#64748b', marginTop: '0.3rem' }}>
        {contractorName && <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}><Building2 size={12} />{contractorName}</span>}
        {project.start_date && <span>📅 {fmtDate(project.start_date, locale)}</span>}
        {project.end_date && <span>→ {fmtDate(project.end_date, locale)}</span>}
      </div>

      {/* Footer cta */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginTop: '0.6rem' }}>
        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: ACCENT, display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
          {i.showDetails} ›
        </span>
      </div>
    </div>
  );
}

export function StatTile({ label, value }) {
  return (
    <div style={{ flex: '1 1 0', minWidth: 80, background: '#f8fafc', borderRadius: 10, padding: '0.65rem 0.5rem', border: '1px solid #e2e8f0', textAlign: 'center' }}>
      <div style={{ fontSize: '0.58rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#94a3b8', marginBottom: '0.3rem', lineHeight: 1.2 }}>{label}</div>
      <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.875rem', color: BRAND }}>{value || '—'}</div>
    </div>
  );
}

export function ProjectDetailView({ project, contractor, onBack, onRespond, i, locale }) {
  const quotes         = project.quotes         || [];
  const invoices       = project.invoices       || [];
  const labour         = project.labourEntries  || [];
  const media          = project.media          || [];
  const diary          = project.diaryEntries   || [];
  const clientInvoices = project.clientInvoices || [];

  const allTabs = [
    { id: 'quote',          label: i.tabQuote,          visible: quotes.length > 0 },
    { id: 'clientInvoices', label: i.tabClientInvoices, visible: clientInvoices.length > 0 },
    { id: 'invoices',       label: i.tabInvoices,       visible: invoices.length > 0 },
    { id: 'labour',         label: i.tabLabour,         visible: labour.length > 0 },
    { id: 'media',          label: i.tabMedia,          visible: media.length > 0 },
    { id: 'diary',          label: i.tabDiary,          visible: diary.length > 0 },
  ].filter(t => t.visible);

  const [activeTab, setActiveTab] = useState(allTabs[0]?.id || 'quote');

  const quoteGross = quotes.reduce((s, q) => {
    const entries = q.entries || [];
    const net = entries.reduce((es, e) => es + Number(e.amount_huf || 0), 0);
    return s + net + Math.round(net * Number(q.tax_percent ?? 27) / 100);
  }, 0);
  const invoiceTotal = invoices.reduce((s, inv) => s + Number(inv.value_huf || 0), 0);
  const labourTotal  = labour.reduce((s, l) => s + Number(l.value_huf || 0), 0);
  const leftColor    = ACTIVE_STATUSES.has(project.status) ? '#3b82f6' : '#94a3b8';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      {/* Detail header */}
      <div style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '0.9rem 1.1rem' }}>
        <button type="button" onClick={onBack}
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.825rem', fontWeight: 700, color: ACCENT, fontFamily: FONT, padding: 0, display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.65rem' }}>
          <ArrowLeft size={14} /> {i.backToProjects}
        </button>

        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
          <DocTypeBadge type="project" i={i} />
          <ProjectStatusPill status={project.status} i={i} />
        </div>
        <h2 style={{ fontSize: '1.1rem', fontWeight: 900, color: BRAND, margin: '0 0 0.3rem', lineHeight: 1.2, borderLeft: `4px solid ${leftColor}`, paddingLeft: '0.65rem' }}>{project.name}</h2>
        {contractor && <div style={{ fontSize: '0.775rem', color: '#64748b', marginBottom: '0.65rem' }}>🏗 {contractor.contractor_name}</div>}

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
          <StatTile label={i.quoteTotalLabel}  value={quoteGross   > 0 ? fmtMoney(quoteGross)   : null} />
          <StatTile label={i.invoicedLabel}    value={invoiceTotal > 0 ? fmtMoney(invoiceTotal) : null} />
          <StatTile label={i.labourCostLabel}  value={labourTotal  > 0 ? fmtMoney(labourTotal)  : null} />
        </div>
      </div>

      {/* Tab bar */}
      {allTabs.length > 0 && (
        <div style={{ display: 'flex', overflowX: 'auto', background: '#fff', borderBottom: '2px solid #e2e8f0', scrollbarWidth: 'none' }}>
          {allTabs.map(t => (
            <button key={t.id} type="button" onClick={() => setActiveTab(t.id)}
              style={{ flexShrink: 0, padding: '0.7rem 1.1rem', fontSize: '0.825rem', fontWeight: 700, fontFamily: FONT, border: 'none', cursor: 'pointer', background: 'none', color: activeTab === t.id ? ACCENT : '#64748b', borderBottom: `2px solid ${activeTab === t.id ? ACCENT : 'transparent'}`, marginBottom: -2, transition: 'color 0.15s' }}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* Tab content */}
      <div style={{ flex: 1, padding: '1rem', overflowY: 'auto', background: '#f8fafc' }}>
        {activeTab === 'quote' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {quotes.map(q => (
              <QuoteCard key={q.id} quote={q} onRespond={onRespond}
                termsPdfUrl={contractor?.terms_pdf_url} termsPdfName={contractor?.terms_pdf_name}
                i={i} locale={locale} />
            ))}
          </div>
        )}

        {activeTab === 'clientInvoices' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {clientInvoices.map(inv => {
              const isPaid = inv.status === 'paid';
              const pillBg  = isPaid ? '#f0fdf4' : '#eff6ff';
              const pillFg  = isPaid ? '#15803d' : '#1d4ed8';
              const pillBorder = isPaid ? '#bbf7d0' : '#bfdbfe';
              const statusLabel = isPaid ? i.clientInvoiceStatusPaid : i.clientInvoiceStatusSent;
              return (
                <div key={inv.id} style={{ background: '#fff', borderRadius: 10, padding: '0.75rem 0.9rem', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: inv.files?.length ? '0.5rem' : 0 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.875rem', fontWeight: 700, color: BRAND }}>{inv.label}</div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: BRAND }}>{fmtMoney(inv.amount_huf)}</span>
                        {inv.due_date && <span>· {fmtDate(inv.due_date, locale)}</span>}
                      </div>
                    </div>
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.15rem 0.55rem', borderRadius: 99, background: pillBg, color: pillFg, border: `1px solid ${pillBorder}`, flexShrink: 0 }}>
                      {statusLabel}
                    </span>
                  </div>
                  {inv.files?.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {inv.files.map(f => (
                        <a key={f.id} href={f.file_url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', fontWeight: 700, color: ACCENT, background: '#eff6ff', borderRadius: 6, padding: '0.25rem 0.6rem', textDecoration: 'none' }}>
                          <FileDown size={12} />
                          {f.file_name || i.clientInvoiceDownload}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'invoices' && (
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textAlign: 'right', marginBottom: '0.5rem' }}>
              {i.invoiceTotalLabel}: <span style={{ fontFamily: 'monospace' }}>{fmtMoney(invoiceTotal)}</span>
            </div>
            {invoices.map(inv => (
              <div key={inv.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.65rem 0.85rem', background: '#fff', borderRadius: 10, marginBottom: '0.5rem', border: '1px solid #e2e8f0' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  {inv.category && <span style={{ fontSize: '0.65rem', fontWeight: 700, background: '#f1f5f9', color: '#475569', borderRadius: 99, padding: '0.1rem 0.45rem', marginRight: '0.35rem' }}>{inv.category}</span>}
                  {inv.description && <span style={{ fontSize: '0.83rem', color: BRAND }}>{inv.description}</span>}
                  {inv.created_at && <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '0.15rem' }}>{fmtDate(inv.created_at, locale)}</div>}
                </div>
                <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.875rem', color: BRAND, whiteSpace: 'nowrap' }}>{fmtMoney(inv.value_huf)}</div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'labour' && (
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textAlign: 'right', marginBottom: '0.5rem' }}>
              {i.labourTotalLabel}: <span style={{ fontFamily: 'monospace' }}>{fmtMoney(labourTotal)}</span>
            </div>
            {labour.map(l => (
              <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', padding: '0.65rem 0.85rem', background: '#fff', borderRadius: 10, marginBottom: '0.5rem', border: '1px solid #e2e8f0' }}>
                <div>
                  <div style={{ fontSize: '0.875rem', fontWeight: 600, color: BRAND }}>{l.labour_type}</div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                    {l.date && fmtDate(l.date, locale)}{l.hours != null && l.unit ? ` · ${l.hours} ${l.unit}` : ''}
                  </div>
                </div>
                {l.value_huf > 0 && <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.875rem', color: BRAND, whiteSpace: 'nowrap' }}>{fmtMoney(l.value_huf)}</div>}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'media' && (
          <MediaSection media={media} />
        )}

        {activeTab === 'diary' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            {diary.map(entry => (
              <div key={entry.id} style={{ background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0', borderLeft: `3px solid ${ACCENT}`, padding: '0.85rem 1rem' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center', marginBottom: '0.3rem' }}>
                  {entry.entry_date && <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#fff', background: ACCENT, borderRadius: 20, padding: '0.15rem 0.55rem' }}>{fmtDate(entry.entry_date, locale)}</span>}
                  {entry.work_type  && <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#475569', background: '#f1f5f9', borderRadius: 20, padding: '0.1rem 0.45rem', border: '1px solid #e2e8f0' }}>{entry.work_type}</span>}
                </div>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: BRAND, margin: '0 0 0.25rem' }}>{entry.title}</h4>
                {entry.body && <p style={{ fontSize: '0.83rem', color: '#475569', margin: '0 0 0.35rem', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{entry.body}</p>}
                {entry.client_note && (
                  <div style={{ fontSize: '0.83rem', color: '#1e40af', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: '0.5rem 0.75rem', marginBottom: '0.35rem' }}>
                    <div style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#3b82f6', marginBottom: '0.2rem' }}>{i.noteLabel}</div>
                    {entry.client_note}
                  </div>
                )}
                <PhotoGrid photos={entry.photos || []} />
              </div>
            ))}
          </div>
        )}

        {allTabs.length === 0 && (
          <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#94a3b8', fontSize: '0.875rem' }}>{i.noSharedItems}</div>
        )}
      </div>
    </div>
  );
}

export function MediaSection({ media }) {
  const [lb, setLb] = useState(null);
  const lbItems = media
    .filter(m => !m.mime_type?.startsWith('application/'))
    .map(m => ({ id: m.id, thumbnail_url: m.thumbnail, drive_view_url: m.url, mime_type: m.mime_type }));
  const lbIndexOf = (m) => lbItems.findIndex(x => x.id === m.id);

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 4, borderRadius: 8, overflow: 'hidden' }}>
        {media.map((m) => {
          const isPdf = m.mime_type === 'application/pdf';
          if (isPdf) {
            return (
              <a key={m.id} href={m.url} target="_blank" rel="noopener noreferrer"
                style={{ aspectRatio: '1', overflow: 'hidden', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 4, textDecoration: 'none', borderRadius: 4 }}>
                <span style={{ fontSize: '1.4rem' }}>📄</span>
                <span style={{ fontSize: '0.6rem', fontWeight: 700, color: '#475569' }}>PDF</span>
              </a>
            );
          }
          return (
            <button key={m.id} onClick={() => setLb(lbIndexOf(m))}
              style={{ aspectRatio: '1', overflow: 'hidden', background: '#e2e8f0', border: 'none', cursor: 'pointer', padding: 0, borderRadius: 4 }}>
              {m.mime_type?.startsWith('video/')
                ? <div style={{ width: '100%', height: '100%', background: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem' }}>▶️</div>
                : <img src={m.thumbnail} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
              }
            </button>
          );
        })}
      </div>
      {lb !== null && <Lightbox media={lbItems} startIndex={lb} onClose={() => setLb(null)} />}
    </>
  );
}
