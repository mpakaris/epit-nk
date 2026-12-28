'use client';

/**
 * Client detail with tabs (mobile pods view)
 * Rose header, 3 tabs: Quotes / Projects / Surveys
 * Edit sheet inline — no separate page.
 */

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { formatMoney, formatDate } from '@/lib/constants';
import useOnline from '@/hooks/useOnline';
import { AlertModal } from '@/components/Modal';
import Sheet from '@/components/mobile/Sheet';
import AftersalesSheet from '@/components/mobile/AftersalesSheet';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';
import { CLIENTS_BG, CLIENTS_DEEP, CLIENTS_TINT, CLIENTS_INK, CARD_SHADOW, ROW_SHADOW } from './clientStyles';
import { SendPortalSheet } from './SendPortalSheet';
import { EditSheet } from './ClientEditSheet';
import SheetActions from '@/components/mobile/SheetActions';
import useClientInvoiced from '@/hooks/useClientInvoiced';
import { isCostInvoice } from '@/lib/calculations';

function StatCard({ label, value, sub }) {
  return (
    <div style={{ flex: 1, minWidth: 0, padding: 12, borderRadius: 20, background: '#fff', boxShadow: CARD_SHADOW, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', letterSpacing: '0.03em' }}>{label}</span>
      <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 20, letterSpacing: '-0.02em', lineHeight: 1.1, color: 'var(--m-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</span>
      <span style={{ fontSize: 12, color: '#5A5F68', fontWeight: 500 }}>{sub}</span>
    </div>
  );
}

function SheetRow({ icon: d, label, onClick, danger, sub }) {
  return (
    <button onClick={onClick} style={{ width: '100%', minHeight: 60, boxSizing: 'border-box', padding: '10px 14px', border: 0, borderRadius: 22, background: '#fff', color: danger ? '#B71C1C' : 'var(--m-ink)', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, fontSize: 16, fontWeight: 700, boxShadow: '0 1px 0 rgba(14,17,22,.05),0 12px 22px -18px rgba(14,17,22,.35)', cursor: 'pointer' }}>
      <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: danger ? '#FDECEC' : '#F1F1F3', color: danger ? '#B71C1C' : '#1A1D23', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d={d} /></svg>
      </span>
      <span style={{ flex: 1, minWidth: 0, lineHeight: 1.2 }}>
        {label}
        {sub && <div style={{ fontSize: 12, fontWeight: 500, color: '#5A5F68', marginTop: 1 }}>{sub}</div>}
      </span>
    </button>
  );
}

function SH({ children }) {
  return (
    <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.55)', display: 'block', marginTop: 4 }}>
      {children}
    </span>
  );
}

const QUOTE_STATUS = {
  draft:    { bg: '#F0F0F2', fg: '#2B3038' },
  sent:     { bg: '#EDE7FB', fg: '#4A2796' },
  accepted: { bg: '#E7F4EC', fg: '#14532D' },
  rejected: { bg: '#FDECEC', fg: '#B71C1C' },
};

export default function ClientDetailMobile({ clientId, onClose }) {
  const tA = useTranslations('aftersales');
  const t = useTranslations('clients');
  const router = useRouter();
  const isOnline = useOnline();
  const {
    clients = [], quotes = [], quoteEntries = [], projects = [], invoices = [], surveys = [],
    userCurrency, updateClient, deleteClient, currentUser,
  } = useApp();
  const invoiced = useClientInvoiced(clientId);

  const p = useCallback((path) => `${path}`, []);

  const [tab, setTab] = useState('s');
  const [mode, setMode] = useState(null); // 'menu' | 'del' | 'edit'
  const [showPortalEmail, setShowPortalEmail] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const { allowed: canPortal } = useFeatureGate('client_portal');
  const [portalGate, setPortalGate] = useState(false);
  const [alertModal, setAlertModal] = useState(null);

  const client = clients.find(c => c.id === clientId);
  const isMine = client?.owner_id === currentUser?.id;

  if (!client) {
    return (
      <div className="pod-screen-dark m-screen-2 m-scroll" style={{ background: CLIENTS_DEEP, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
        <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 16, fontWeight: 600, textAlign: 'center' }}>{t('clientNotFound')}</p>
        <button onClick={() => onClose ? onClose() : router.push(p('/ugyfelek'))} style={{ height: 52, padding: '0 24px', border: 0, borderRadius: 26, background: CLIENTS_BG, color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
          {t('backToClients')}
        </button>
      </div>
    );
  }

  const clientQuotes = quotes.filter(q => q.client_id === client.id);
  const quoteProjectIds = new Set(clientQuotes.filter(q => q.project_id).map(q => q.project_id));
  const clientProjects = projects.filter(proj => proj.client_id === client.id || quoteProjectIds.has(proj.id));
  const clientSurveys = surveys.filter(s => s.client_id === client.id);

  const totalQuoteValue = clientQuotes.reduce((sum, q) =>
    sum + quoteEntries.filter(e => e.quote_id === q.id).reduce((s, e) => s + Number(e.amount_huf || 0), 0), 0);
  const totalExpenses = clientProjects.reduce((sum, proj) =>
    sum + invoices.filter(inv => inv.project_id === proj.id && isCostInvoice(inv)).reduce((s, inv) => s + Number(inv.value_huf || 0), 0), 0);

  const portalUrl = client.email
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/portal?email=${encodeURIComponent(client.email)}`
    : null;

  const portalPreviewUrl = client.email
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/portal/dashboard?as=${encodeURIComponent(client.email)}`
    : null;

  const copyPortalLink = () => {
    if (!canPortal) { setPortalGate(true); return; }
    if (!portalUrl) return;
    navigator.clipboard.writeText(portalUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteClient(client.id);
      if (onClose) onClose(); else router.push(p('/ugyfelek'));
    } catch (err) {
      setAlertModal({ message: err.message || t('createError') });
      setMode(null);
    } finally {
      setDeleting(false);
    }
  };

  const TABS = [
    { id: 's', label: `${t('detailTabSurveys')} (${clientSurveys.length})` },
    { id: 'q', label: `${t('detailTabQuotes')} (${clientQuotes.length})` },
    { id: 'p', label: `${t('detailTabProjects')} (${clientProjects.length})` },
  ];

  const shareCount = client.client_collective_shares?.length || 0;

  return (
    <div className="pod-screen-dark m-screen-2 m-scroll" style={{ background: CLIENTS_DEEP }}>

      {!isOnline && (
        <div role="alert" style={{ position: 'fixed', top: 56, left: 0, right: 0, zIndex: 50, background: '#B71C1C', color: '#fff', padding: '10px 16px', fontSize: 13, fontWeight: 700, textAlign: 'center' }}>
          {t('offlineBanner')}
        </div>
      )}

      <header style={{ background: CLIENTS_BG, padding: 'calc(env(safe-area-inset-top) + 20px) 16px 20px', borderRadius: '0 0 32px 32px', position: 'relative', overflow: 'hidden' }}>
        <span aria-hidden style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.08)' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <button onClick={() => onClose ? onClose() : router.push(p('/ugyfelek'))} aria-label={t('backToClients')} style={{ width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <span style={{ height: 32, padding: '0 12px', borderRadius: 16, background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
            {isMine ? t('personalWorkspace') : t('sharedLabel')}
          </span>
          {isMine ? (
            <button onClick={() => setMode('menu')} aria-label={t('actionsLabel')} style={{ width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M5 12h.01M12 12h.01M19 12h.01" /></svg>
            </button>
          ) : <span style={{ width: 48 }} />}
        </div>
        <span style={{ position: 'relative', fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.78)', display: 'block', marginBottom: 4 }}>
          {t('detailsTitle')}
        </span>
        <h1 style={{ position: 'relative', margin: '0 0 4px', fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1, color: '#fff' }}>
          {client.name}
        </h1>
        {client.company_name && (
          <p style={{ position: 'relative', margin: 0, fontSize: 15, fontWeight: 600, color: 'rgba(255,255,255,0.88)' }}>{client.company_name}</p>
        )}
      </header>

      <div style={{ padding: '16px 16px 100px', display: 'flex', flexDirection: 'column', gap: 12 }}>

        <SH>{t('detailSectionOverview')}</SH>
        <div style={{ display: 'flex', gap: 10 }}>
          <StatCard label={t('detailTotalQuotes')} value={formatMoney(totalQuoteValue, userCurrency)} sub={t('detailQuotesCount', { count: clientQuotes.length })} />
          <StatCard label={t('detailExpenses')} value={formatMoney(totalExpenses, userCurrency)} sub={t('detailProjectsCount', { count: clientProjects.length })} />
        </div>
        <div style={{ display: 'flex', marginTop: 10 }}>
          <StatCard label={t('detailInvoiced')} value={invoiced == null ? '—' : formatMoney(invoiced, userCurrency)} />
        </div>

        <SH>{t('detailSectionContact')}</SH>
        <div style={{ borderRadius: 26, background: '#fff', boxShadow: CARD_SHADOW, padding: '8px 14px' }}>
          {client.phone && (
            <a href={`tel:${client.phone}`} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, textDecoration: 'none' }}>
              <span style={{ flexShrink: 0, width: 40, height: 40, borderRadius: 13, background: CLIENTS_TINT, color: CLIENTS_INK, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A15 15 0 013 6a2 2 0 012-2z" /></svg>
              </span>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: 'var(--m-ink)' }}>{client.phone}</span>
            </a>
          )}
          {client.email && (
            <a href={`mailto:${client.email}`} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, textDecoration: 'none' }}>
              <span style={{ flexShrink: 0, width: 40, height: 40, borderRadius: 13, background: CLIENTS_TINT, color: CLIENTS_INK, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M3 6h18v12H3zM3 7l9 7 9-7" /></svg>
              </span>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: 'var(--m-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{client.email}</span>
            </a>
          )}
          {client.address && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44 }}>
              <span style={{ flexShrink: 0, width: 40, height: 40, borderRadius: 13, background: CLIENTS_TINT, color: CLIENTS_INK, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 11l8-7 8 7v9H4z" /></svg>
              </span>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: 'var(--m-ink)' }}>{client.address}</span>
            </div>
          )}
          {!client.phone && !client.email && !client.address && (
            <div style={{ padding: '10px 0', fontSize: 14, color: '#5A5F68' }}>{t('detailNoContact')}</div>
          )}
          {(client.gdpr_consented_at || client.discount_percent > 0 || shareCount > 0) && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '6px 0 8px' }}>
              {client.gdpr_consented_at && (
                <span style={{ height: 24, padding: '0 8px', borderRadius: 12, fontSize: 11, fontWeight: 700, background: '#E7F4EC', color: '#14532D', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M5 12l5 5 9-10" /></svg>
                  GDPR
                </span>
              )}
              {client.discount_percent > 0 && (
                <span style={{ height: 24, padding: '0 8px', borderRadius: 12, fontSize: 11, fontWeight: 700, background: CLIENTS_TINT, color: CLIENTS_INK, display: 'inline-flex', alignItems: 'center' }}>
                  {client.discount_percent}% {t('discountAbbr')}
                </span>
              )}
              {shareCount > 0 && (
                <span style={{ height: 24, padding: '0 8px', borderRadius: 12, fontSize: 11, fontWeight: 700, background: '#EDE7FB', color: '#4A2796', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M9 8a3 3 0 106 0 3 3 0 10-6 0M3 20c0-3 2.7-5 6-5M21 20c0-3-2.7-5-6-5M7 20c0-2.2 2.2-4 5-4s5 1.8 5 4" /></svg>
                  {t('collectivesCount', { count: shareCount })}
                </span>
              )}
            </div>
          )}
        </div>

        <SH>{t('detailSectionDocuments')}</SH>
        <div style={{ display: 'flex', gap: 6, background: 'rgba(255,255,255,0.12)', padding: 4, borderRadius: 28 }}>
          {TABS.map(tb => (
            <button key={tb.id} onClick={() => setTab(tb.id)} aria-pressed={tab === tb.id} style={{ flex: 1, minWidth: 0, height: 48, border: 0, borderRadius: 22, background: tab === tb.id ? '#fff' : 'transparent', color: tab === tb.id ? CLIENTS_INK : '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', padding: '0 4px' }}>
              {tb.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {tab === 'q' && (clientQuotes.length === 0 ? (
            <p style={{ color: 'rgba(255,255,255,0.65)', fontSize: 14, textAlign: 'center', padding: '8px 0' }}>{t('noQuotesForClient')}</p>
          ) : clientQuotes.map(quote => {
            const qTotal = quoteEntries.filter(e => e.quote_id === quote.id).reduce((s, e) => s + Number(e.amount_huf || 0), 0);
            const st = QUOTE_STATUS[quote.status] || QUOTE_STATUS.draft;
            return (
              <button key={quote.id} onClick={() => router.push(p(`/ajanlatok/${quote.id}`))} style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', border: 0, borderRadius: 22, background: '#fff', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, boxShadow: ROW_SHADOW }}>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <b style={{ fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{quote.title}</b>
                  <span style={{ fontSize: 12, color: '#5A5F68' }}>{formatDate(quote.created_at)}</span>
                  <span style={{ height: 22, padding: '0 8px', borderRadius: 11, fontSize: 11, fontWeight: 700, alignSelf: 'flex-start', background: st.bg, color: st.fg, display: 'inline-flex', alignItems: 'center' }}>{quote.status}</span>
                </span>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 17, color: 'var(--m-ink)', whiteSpace: 'nowrap' }}>{formatMoney(qTotal, userCurrency)}</span>
              </button>
            );
          }))}

          {tab === 'p' && (clientProjects.length === 0 ? (
            <p style={{ color: 'rgba(255,255,255,0.65)', fontSize: 14, textAlign: 'center', padding: '8px 0' }}>{t('noProjectsForClient')}</p>
          ) : clientProjects.map(proj => {
            const cost = invoices.filter(inv => inv.project_id === proj.id && isCostInvoice(inv)).reduce((s, inv) => s + Number(inv.value_huf || 0), 0);
            return (
              <button key={proj.id} onClick={() => router.push(p(`/projektek/${proj.id}`))} style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', border: 0, borderRadius: 22, background: '#fff', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, boxShadow: ROW_SHADOW }}>
                <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: '#E3E7EE', color: '#263248', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M3 7h6l2 2h10v11H3z" /></svg>
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{proj.name}</b>
                  <span style={{ fontSize: 12, color: '#5A5F68' }}>{proj.description || proj.location || ''}</span>
                </span>
                <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 15, color: 'var(--m-ink)', whiteSpace: 'nowrap' }}>{formatMoney(cost, userCurrency)}</span>
              </button>
            );
          }))}

          {tab === 's' && (clientSurveys.length === 0 ? (
            <p style={{ color: 'rgba(255,255,255,0.65)', fontSize: 14, textAlign: 'center', padding: '8px 0' }}>{t('noSurveysForClient')}</p>
          ) : clientSurveys.map(surv => (
            <button key={surv.id} onClick={() => router.push(p(`/felmeres/${surv.id}`))} style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', border: 0, borderRadius: 22, background: '#fff', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, boxShadow: ROW_SHADOW }}>
              <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: '#D9F2EE', color: '#0A5C53', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M3 17L17 3l4 4L7 21zM8 12l2 2M11 9l2 2M14 6l2 2" /></svg>
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{surv.title}</b>
                <span style={{ fontSize: 12, color: '#5A5F68' }}>{surv.location && `${surv.location} · `}{formatDate(surv.date)}</span>
              </span>
            </button>
          )))}
        </div>

        <SH>{t('detailSectionPortal')}</SH>
        <div style={{ borderRadius: 26, background: CLIENTS_TINT, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flexShrink: 0, width: 40, height: 40, borderRadius: 13, background: CLIENTS_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></svg>
            </span>
            <span style={{ flex: 1, fontSize: 16, fontWeight: 700, color: CLIENTS_INK }}>{t('clientPortalLabel')}</span>
          </div>

          {/* How it works */}
          <div style={{ background: 'rgba(184,69,107,0.08)', borderRadius: 14, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: CLIENTS_INK }}>{t('portalHowItWorks')}</span>
            {[t('portalStep1'), t('portalStep2'), t('portalStep3')].map((step, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <span style={{ flexShrink: 0, width: 20, height: 20, borderRadius: 10, background: CLIENTS_BG, color: '#fff', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>{i + 1}</span>
                <span style={{ fontSize: 13, color: CLIENTS_INK, lineHeight: 1.45, fontWeight: 500 }}>{step}</span>
              </div>
            ))}
          </div>
          {client.email ? (
            <>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: CLIENTS_INK, lineHeight: 1.4 }}>
                {t('clientPortalLoginInfo')} <strong>{client.email}</strong>
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={copyPortalLink} style={{ flex: 1, height: 52, border: 0, borderRadius: 26, background: CLIENTS_BG, color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M9 9h11v11H9zM5 15V4h11" /></svg>
                  {copied ? t('copiedBtn') : t('copyPortalLink')}
                </button>
                <button onClick={() => canPortal ? setShowPortalEmail(true) : setPortalGate(true)} style={{ flex: 1, height: 52, border: 0, borderRadius: 26, background: '#fff', color: CLIENTS_INK, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M3 6h18v12H3zM3 7l9 7 9-7" /></svg>
                  {t('sendPortalEmail')}
                </button>
              </div>
              {portalPreviewUrl && (
                <a href={portalPreviewUrl} target="_blank" rel="noopener noreferrer"
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, border: `1.5px solid ${CLIENTS_BG}`, borderRadius: 26, background: 'transparent', color: CLIENTS_BG, fontSize: 14, fontWeight: 700, textDecoration: 'none' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  {t('previewPortalBtn')}
                </a>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', gap: 10, background: '#FFF4E5', borderRadius: 14, padding: 12, color: '#6B3A00' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={{ flexShrink: 0 }} aria-hidden><path d="M12 8v5M12 16h.01M12 3l10 18H2z" /></svg>
              <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.45 }}>{t('noEmailForPortal')}</span>
            </div>
          )}
        </div>
        {isMine && (
          <button type="button" onClick={() => setMode('aftersales')} style={{ flexShrink: 0, minHeight: 56, border: 0, borderRadius: 28, background: '#fff', color: CLIENTS_INK, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
            {tA('open')}
          </button>
        )}
      </div>

      {mode === 'aftersales' && <AftersalesSheet client={client} onClose={() => setMode(null)} />}

      {/* Menu sheet */}
      {mode === 'menu' && (
        <Sheet onClose={() => setMode(null)} ariaLabel={t('actionsLabel')} gap={8}>
          <p style={{ margin: '0 4px 4px', fontSize: 17, fontWeight: 700, color: 'var(--m-ink)' }}>{client.name}</p>
          <SheetRow icon="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" label={t('editTitle')} onClick={() => setMode('edit')} />
          <SheetRow icon="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" label={t('deleteTitle')} danger onClick={() => setMode('del')} />
        </Sheet>
      )}

      {/* Delete confirm sheet */}
      {mode === 'del' && (
        <Sheet
          onClose={() => setMode(null)}
          ariaLabel={t('deleteConfirmTitle')}
          gap={8}
          footer={
          <SheetActions onCancel={() => setMode(null)} label={t('cancel')}>
            <button onClick={handleDelete} disabled={deleting} style={{ height: 60, border: 0, borderRadius: 30, background: '#B71C1C', color: '#fff', fontSize: 17, fontWeight: 700, cursor: deleting ? 'default' : 'pointer', width: '100%' }}>
                {deleting ? t('deleting') : t('deleteTitle')}
              </button>
          </SheetActions>
        }
        >
          <p style={{ margin: '0 4px 4px', fontSize: 17, fontWeight: 700, color: 'var(--m-ink)' }}>{t('deleteConfirmTitle')}</p>
          <p style={{ margin: '0 4px 8px', fontSize: 15, fontWeight: 500, color: '#5A5F68', lineHeight: 1.45 }}>
            {t('deleteConfirmMessage', { name: client.name })}
          </p>
        </Sheet>
      )}

      {/* Edit sheet */}
      {mode === 'edit' && (
        <EditSheet
          key={client.id}
          client={client}
          onSave={(data) => updateClient(client.id, data)}
          onClose={() => setMode(null)}
          t={t}
        />
      )}

      {/* Send portal email sheet */}
      {showPortalEmail && (
        <SendPortalSheet
          key={client.id + '-portal'}
          client={client}
          portalUrl={portalUrl}
          onClose={() => setShowPortalEmail(false)}
          t={t}
        />
      )}

      <UpgradePrompt target="basic" isOpen={portalGate} onClose={() => setPortalGate(false)} />

      <AlertModal isOpen={!!alertModal} onClose={() => setAlertModal(null)} message={alertModal?.message} />
    </div>
  );
}
