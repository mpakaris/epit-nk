'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  LogOut, 
  ArrowLeft, 
} from 'lucide-react';
import { PORTAL_I18N } from '@/lib/landingI18n';
import { useLandingLocale } from '@/hooks/useLandingLocale';
import { CARD_SHADOW } from '@/lib/mobileShadow';
import { QuoteCard } from './QuoteCard';
import { ProjectListCard, ProjectDetailView } from './ProjectViews';
import { Pod, HEADING_FONT } from './PortalPieces';
import { FONT } from './portalShared';

// ── constants ─────────────────────────────────────────────────────────────────

// ── micro-components ─────────────────────────────────────────────────────────

// ── ThreadView (portal) ───────────────────────────────────────────────────────

// ── QuoteCard ─────────────────────────────────────────────────────────────────

// ── ProjectListCard ───────────────────────────────────────────────────────────

// ── Pod shell ─────────────────────────────────────────────────────────────────

const SAND          = '#EDEBE5';
const OFFER_COLOR   = '#6D3FD1';
const OFFER_DEEP    = '#1C1038';
const PROJECT_COLOR = '#1F2A3C';
const PROJECT_DEEP  = '#0B0F17';
const INK           = '#0E1116';

function QuoteIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h6"/>
    </svg>
  );
}

function ProjectIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V5h6v3M3 13h18"/>
    </svg>
  );
}

function PodEmpty({ message }) {
  return (
    <div style={{
      borderRadius: 16, padding: '20px 16px', textAlign: 'center',
      background: 'rgba(255,255,255,0.07)',
    }}>
      <p style={{ margin: 0, fontSize: 14, color: 'rgba(255,255,255,0.4)', fontFamily: FONT }}>{message}</p>
    </div>
  );
}

// ── ProjectDetailView ─────────────────────────────────────────────────────────

// ── Main Dashboard ────────────────────────────────────────────────────────────

function PortalDashboard() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const asEmail      = searchParams.get('as');
  const [locale]     = useLandingLocale();
  const i            = PORTAL_I18N[locale] || PORTAL_I18N.hu;

  const [email, setEmail]                           = useState('');
  const [saMode, setSaMode]                         = useState(false);
  const [previewMode, setPreviewMode]               = useState(false);
  const [contractors, setContractors]               = useState([]);
  const [loading, setLoading]                       = useState(true);
  const [error, setError]                           = useState('');
  const [selectedProject,    setSelectedProject]    = useState(null);
  const [selectedContractor, setSelectedContractor] = useState(null);
  const [threads, setThreads]                       = useState([]);

  useEffect(() => {
    if (asEmail) {
      fetch('/api/auth/profile')
        .then(r => r.json())
        .then(({ profile }) => {
          if (!profile) { router.replace('/portal'); return; }
          if (profile.role === 'superadmin') {
            setSaMode(true);
          } else {
            setPreviewMode(true);
          }
          setEmail(asEmail);
          fetchData(asEmail);
        })
        .catch(() => router.replace('/portal'));
    } else {
      fetch('/api/portal/session')
        .then(r => r.ok ? r.json() : null)
        .then(session => {
          if (!session) { router.replace('/portal'); return; }
          setEmail(session.email);
          fetchData(null);
        })
        .catch(() => router.replace('/portal'));
    }
  }, [asEmail]);

  const fetchThreads = useCallback(async () => {
    try {
      const res = await fetch('/api/portal/threads');
      if (res.ok) { const d = await res.json(); setThreads(d.threads || []); }
    } catch { /* non-fatal */ }
  }, []);

  const fetchData = useCallback(async (overrideEmail) => {
    setLoading(true); setError('');
    try {
      const url = overrideEmail ? `/api/portal/data?email=${encodeURIComponent(overrideEmail)}` : '/api/portal/data';
      const [res] = await Promise.all([fetch(url), fetchThreads()]);
      const data  = await res.json();
      if (!res.ok) throw new Error(data.error || i.errGeneric);
      setContractors(data.contractors || []);
    } catch (e) {
      setError(e.message);
    } finally { setLoading(false); }
  }, [i, fetchThreads]);

  useEffect(() => {
    const interval = setInterval(fetchThreads, 30000);
    return () => clearInterval(interval);
  }, [fetchThreads]);

  const handleRespond = async (quoteId, action, comment = '') => {
    const res  = await fetch(`/api/portal/quotes/${quoteId}/respond`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, comment }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || i.errGeneric);
    if (action !== 'question') {
      setContractors(prev => prev.map(c => ({
        ...c,
        standaloneQuotes: (c.standaloneQuotes || []).map(q => q.id === quoteId ? { ...q, status: action } : q),
        projects: c.projects.map(p => ({
          ...p, quotes: (p.quotes || []).map(q => q.id === quoteId ? { ...q, status: action } : q),
        })),
      })));
      setSelectedProject(prev => prev ? ({
        ...prev, quotes: (prev.quotes || []).map(q => q.id === quoteId ? { ...q, status: action } : q),
      }) : null);
    }
  };

  const handleQuestionSent = (quoteId, messageBody) => {
    setThreads(prev => {
      const existing = prev.find(t => t.quote_id === quoteId);
      const newMsg = { id: `optimistic-${Date.now()}`, thread_id: existing?.id || null, sender_type: 'client', body: messageBody, read_at: null, created_at: new Date().toISOString() };
      if (existing) return prev.map(t => t.quote_id === quoteId ? { ...t, messages: [...(t.messages || []), newMsg] } : t);
      return [...prev, { id: `pending-${quoteId}`, quote_id: quoteId, messages: [newMsg] }];
    });
  };

  const handleLogout = async () => {
    await fetch('/api/portal/logout', { method: 'POST' });
    router.replace('/portal');
  };

  // Aggregate across all contractors
  const multipleContractors = contractors.length > 1;
  const allQuotes   = contractors.flatMap(c => (c.standaloneQuotes || []).map(q => ({ ...q, _c: c })));
  const allProjects = contractors.flatMap(c => (c.projects || []).map(p => ({ ...p, _c: c })));
  const pendingQuotes = allQuotes.filter(q => q.status === 'sent').length;

  const bodyStyle = {
    maxWidth: 440, margin: '0 auto', padding: '20px 16px 40px',
    width: '100%', display: 'flex', flexDirection: 'column', gap: 12,
  };

  return (
    <div style={{ minHeight: '100vh', background: SAND, fontFamily: FONT, WebkitFontSmoothing: 'antialiased' }}>

      {/* SA mode banner */}
      {saMode && (
        <div style={{ background: '#854d0e', color: '#fef9c3', padding: '8px 16px', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 12, fontFamily: FONT }}>
          <span style={{ flex: 1 }}>👁 {i.saBanner} {email}</span>
          <button type="button" onClick={() => router.push('/superadmin/portals')}
            style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 6, padding: '3px 10px', cursor: 'pointer', color: '#fef9c3', fontWeight: 700, fontSize: 12, fontFamily: FONT, display: 'flex', alignItems: 'center', gap: 4 }}>
            <ArrowLeft size={12} /> {i.saBackBtn}
          </button>
        </div>
      )}

      {/* Contractor preview banner */}
      {previewMode && (
        <div style={{ background: OFFER_COLOR, color: '#fff', padding: '8px 16px', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 12, fontFamily: FONT }}>
          <span style={{ flex: 1 }}>👁 {i.previewBanner} · {email}</span>
          <button type="button" onClick={() => router.push('/ugyfelek')}
            style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 6, padding: '3px 10px', cursor: 'pointer', color: '#fff', fontWeight: 700, fontSize: 12, fontFamily: FONT, display: 'flex', alignItems: 'center', gap: 4 }}>
            <ArrowLeft size={12} /> {i.previewBackBtn}
          </button>
        </div>
      )}

      {/* Top bar */}
      <div style={{ position: 'sticky', top: 0, zIndex: 100, background: SAND, borderBottom: '1px solid #DDD9D0' }}>
        <div style={{ maxWidth: 440, margin: '0 auto', padding: '0 16px', height: 56, display: 'flex', alignItems: 'center' }}>
          <span style={{ flex: 1, fontFamily: HEADING_FONT, fontSize: 24, fontWeight: 800, color: INK, letterSpacing: '-0.03em' }}>
            okosszaki<span style={{ color: '#6F93FF' }}>.</span>
          </span>
          {!saMode && !previewMode && (
            <button type="button" onClick={handleLogout}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'rgba(0,0,0,0.07)', border: 'none', borderRadius: 20, cursor: 'pointer', fontSize: 13, fontWeight: 700, color: INK, fontFamily: FONT, minHeight: 36 }}>
              <LogOut size={14} /> {i.logoutBtn}
            </button>
          )}
        </div>
      </div>

      {/* Detail view — replaces list */}
      {selectedProject && (
        <div style={{ maxWidth: 440, margin: '0 auto', width: '100%' }}>
          <ProjectDetailView
            project={selectedProject} contractor={selectedContractor}
            onBack={() => { setSelectedProject(null); setSelectedContractor(null); }}
            onRespond={handleRespond} i={i} locale={locale}
          />
        </div>
      )}

      {/* Pod list view */}
      {!selectedProject && (
        <div style={bodyStyle}>

          {/* Welcome line */}
          {!loading && !error && email && (
            <p style={{ margin: '4px 0 8px', fontSize: 14, color: '#5A5F68', fontWeight: 600 }}>
              {i.welcomeTitle} · <span style={{ color: INK }}>{email}</span>
            </p>
          )}

          {/* Loading */}
          {loading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
              {[OFFER_COLOR, PROJECT_COLOR].map(c => (
                <div key={c} style={{ height: 72, borderRadius: 24, background: c, opacity: 0.4 }} />
              ))}
            </div>
          )}

          {/* Error */}
          {!loading && error && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 16, padding: '16px 20px', color: '#b91c1c', fontSize: 14 }}>
              {error}
            </div>
          )}

          {/* Empty state */}
          {!loading && !error && contractors.length === 0 && (
            <div style={{ textAlign: 'center', padding: '48px 24px', background: '#fff', borderRadius: 24, boxShadow: CARD_SHADOW }}>
              <p style={{ fontSize: '2rem', margin: '0 0 12px' }}>📋</p>
              <p style={{ fontWeight: 700, color: INK, margin: '0 0 6px', fontFamily: HEADING_FONT, fontSize: 18 }}>{i.noContent}</p>
              <p style={{ fontSize: 14, color: '#5A5F68', margin: 0, lineHeight: 1.5 }}>{i.noContentDesc}</p>
            </div>
          )}

          {/* Pods */}
          {!loading && !error && contractors.length > 0 && (
            <>
              {/* Ajánlatok pod */}
              <Pod
                color={OFFER_COLOR}
                deepBg={OFFER_DEEP}
                icon={<QuoteIcon />}
                label={i.quotesLabel}
                count={allQuotes.length}
                pendingCount={pendingQuotes}
                defaultOpen={pendingQuotes > 0 || allProjects.length === 0}
              >
                {allQuotes.length === 0 ? (
                  <PodEmpty message={i.noContent} />
                ) : (
                  allQuotes.map(q => (
                    <QuoteCard
                      key={q.id}
                      quote={q}
                      onRespond={handleRespond}
                      onQuestionSent={handleQuestionSent}
                      thread={(threads || []).find(t => t.quote_id === q.id) || null}
                      termsPdfUrl={q._c.terms_pdf_url}
                      termsPdfName={q._c.terms_pdf_name}
                      contractorName={multipleContractors ? q._c.contractor_name : null}
                      i={i}
                      locale={locale}
                    />
                  ))
                )}
              </Pod>

              {/* Projektek pod */}
              <Pod
                color={PROJECT_COLOR}
                deepBg={PROJECT_DEEP}
                icon={<ProjectIcon />}
                label={i.projectsLabel}
                count={allProjects.length}
                defaultOpen={allProjects.length > 0 && allQuotes.length === 0}
              >
                {allProjects.length === 0 ? (
                  <PodEmpty message={i.noContent} />
                ) : (
                  allProjects.map(p => (
                    <ProjectListCard
                      key={p.id}
                      project={p}
                      onSelect={() => { setSelectedProject(p); setSelectedContractor(p._c); }}
                      contractorName={multipleContractors ? p._c.contractor_name : null}
                      i={i}
                      locale={locale}
                    />
                  ))
                )}
              </Pod>
            </>
          )}
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default function PortalDashboardPage() {
  return <Suspense><PortalDashboard /></Suspense>;
}
