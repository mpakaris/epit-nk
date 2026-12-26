'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import { useApp } from '@/context/AppContext';
import BottomSheet from '@/components/mobile/BottomSheet';
import Sheet from '@/components/mobile/Sheet';
import PreCheckSendSheet, { preCheckLink } from '@/components/mobile/PreCheckSendSheet';
import { newDocumentPath } from '@/lib/cardSteps';
import { ClipboardList, FileText, Eye, Send } from 'lucide-react';
import { apiFetch } from '@/lib/apiFetch';

const C       = '#0891B2'; // cyan — precheck module color
const DEEP    = '#0D0F13';
const GLASS   = 'rgba(255,255,255,0.18)';
const CARD_SH = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.70), 0 3px 6px -2px rgba(0,0,0,0.30)';

function statusChip(status) {
  if (status === 'submitted') return { key: 'statusSubmitted', bg: 'rgba(255,255,255,0.22)', fg: '#fff' };
  if (status === 'closed')    return { key: 'statusClosed',    bg: 'rgba(255,255,255,0.14)', fg: 'rgba(255,255,255,0.7)' };
  return                               { key: 'statusPending', bg: 'rgba(255,255,255,0.14)', fg: 'rgba(255,255,255,0.8)' };
}

function Pod({ title, icon, children, open, onToggle }) {
  return (
    <div style={{ borderRadius: 24, overflow: 'hidden', boxShadow: CARD_SH, background: '#fff' }}>
      <button type="button" onClick={onToggle}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px', border: 0, background: '#fff', cursor: 'pointer', textAlign: 'left' }}>
        <span style={{ flexShrink: 0, width: 40, height: 40, borderRadius: 20, background: `${C}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {icon}
        </span>
        <span style={{ flex: 1, fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 17, fontWeight: 700, color: '#0E1116' }}>{title}</span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8A8E95" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"
          style={{ flexShrink: 0, transition: 'transform 0.28s cubic-bezier(0.4,0,0.2,1)', transform: open ? 'rotate(180deg)' : 'none' }}>
          <path d="M6 9l6 6 6-6"/>
        </svg>
      </button>
      <div className={`pod-anim${open ? ' open' : ''}`}>
        <div>
          <div style={{ padding: '0 18px 18px', borderTop: '1px solid #F1F1F3', display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 14 }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PreCheckDetailMobile() {
  const { id }  = useParams();
  const router  = useRouter();
  const tP      = useTranslations('preCheck');
  const tc      = useTranslations('common');
  const locale  = useLocale();
  const { isDemoMode } = useApp();

  const p = path => isDemoMode ? `/demo${path}` : path;

  const [preCheck, setPreCheck]   = useState(null);
  const [media, setMedia]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [menuOpen, setMenuOpen]   = useState(false);
  const [openPod, setOpenPod]     = useState(null); // 'prompt' | 'qa' | 'media'
  const [lightbox, setLightbox]   = useState(null);
  const [declining, setDeclining] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sending, setSending]     = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const togglePod = (key) => setOpenPod(prev => prev === key ? null : key);

  useEffect(() => {
    if (!id) return;
    apiFetch(`/api/pre-checks/${id}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d) { setPreCheck(d.pre_check); setMedia(d.media || []); }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  const handleDelete = useCallback(async () => {
    setDeclining(true);
    try {
      const res = await apiFetch(`/api/pre-checks/${id}`, { quiet: true,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close' }),
      });
      if (res.ok) { router.push(p('/dashboard')); return; }
      const { error } = await res.json().catch(() => ({}));
      setDeleteError(error || tc('genericError'));
    } finally {
      setDeclining(false);
    }
  }, [id, router, p]);

  // ── Lightbox ──────────────────────────────────────────────────────────────
  if (lightbox !== null && media[lightbox]) {
    const m = media[lightbox];
    return (
      <div style={{ position: 'fixed', inset: 0, background: '#000', zIndex: 999, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'calc(env(safe-area-inset-top) + 16px) 20px 16px' }}>
          <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14, fontWeight: 700 }}>{lightbox + 1} / {media.length}</span>
          <button onClick={() => setLightbox(null)} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(255,255,255,0.12)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          {lightbox > 0 && (
            <button onClick={() => setLightbox(i => i - 1)} style={{ position: 'absolute', left: 12, width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(255,255,255,0.15)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
          )}
          {m.mime_type?.startsWith('image/')
            ? <img src={m.public_url} alt={m.file_name} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
            : <video src={m.public_url} controls style={{ maxWidth: '100%', maxHeight: '100%' }} />
          }
          {lightbox < media.length - 1 && (
            <button onClick={() => setLightbox(i => i + 1)} style={{ position: 'absolute', right: 12, width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(255,255,255,0.15)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
          )}
        </div>
        <div style={{ padding: '20px', paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }} />
      </div>
    );
  }

  // ── Loading ───────────────────────────────────────────────────────────────
  if (loading) return (
    <div style={{ minHeight: 'var(--100vh,100dvh)', background: DEEP, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke={C} strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }}><path d="M21 12a9 9 0 11-6.219-8.56"/></svg>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  if (!preCheck) return (
    <div style={{ minHeight: 'var(--100vh,100dvh)', background: DEEP, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 16 }}>
      {tP('notFound')}
    </div>
  );

  const statusCfg  = statusChip(preCheck.status);
  const voiceText  = (preCheck.voice_notes || [])[0]?.text || '';
  const questions  = preCheck.questions  || [];
  const answers    = preCheck.answers    || [];
  const images     = media.filter(m => m.mime_type?.startsWith('image/'));
  const videos     = media.filter(m => m.mime_type?.startsWith('video/'));

  const getAnswer = (qId) => answers.find(a => a.question_id === qId);

  return (
    <div style={{ minHeight: 'var(--100vh,100dvh)', background: DEEP, fontFamily: "'Plus Jakarta Sans',system-ui,sans-serif", color: '#fff' }}>

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <header style={{ position: 'relative', overflow: 'hidden', padding: 'calc(env(safe-area-inset-top) + 14px) 16px 20px', background: C, borderRadius: '0 0 32px 32px' }}>
        <span aria-hidden="true" style={{ position: 'absolute', right: -100, top: -130, width: 320, height: 320, borderRadius: 160, background: 'rgba(255,255,255,0.08)', pointerEvents: 'none' }} />

        {/* Top row: back + context menu */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <button onClick={() => router.back()} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: GLASS, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M15 6l-6 6 6 6"/></svg>
          </button>
          <button onClick={() => setMenuOpen(true)} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: GLASS, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>
          </button>
        </div>

        {/* Kicker + title */}
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.75)' }}>
            {tP('listSectionTitle')}
          </span>
          <h1 style={{ margin: 0, fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {preCheck.title}
          </h1>
        </div>

        {/* Contact + status row */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
          {preCheck.contact_email && (
            <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.8)' }}>{preCheck.contact_email}</span>
          )}
          {preCheck.contact_phone && !preCheck.contact_email && (
            <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.8)' }}>{preCheck.contact_phone}</span>
          )}
          <span style={{ height: 26, padding: '0 10px', borderRadius: 13, background: statusCfg.bg, color: statusCfg.fg, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>
            {tP(statusCfg.key)}
          </span>
          {preCheck.submitted_at && (
            <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.55)' }}>
              {new Date(preCheck.submitted_at).toLocaleDateString(locale, { month: 'long', day: 'numeric' })}
            </span>
          )}
        </div>
      </header>

      {/* ── Pods ──────────────────────────────────────────────────────────── */}
      <div style={{ padding: '16px 16px calc(env(safe-area-inset-bottom) + 40px)', display: 'flex', flexDirection: 'column', gap: 12 }}>

        {/* Prompt pod */}
        {voiceText ? (
          <Pod open={openPod === 'prompt'} onToggle={() => togglePod('prompt')} title={tP('dictatedText')} icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C} strokeWidth="2.2" strokeLinecap="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/></svg>
          }>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 500, color: '#3A3F4A', lineHeight: 1.65 }}>{voiceText}</p>
          </Pod>
        ) : null}

        {/* Questions + Answers pod */}
        <Pod open={openPod === 'qa'} onToggle={() => togglePod('qa')} title={`${tP('questionsAndAnswers')} (${questions.length})`} icon={
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C} strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3M12 17h.01"/></svg>
        }>
          {questions.length === 0 ? (
            <span style={{ fontSize: 14, color: '#8A8E95' }}>{tP('noQuestionsYet')}</span>
          ) : questions.map((q, i) => {
            const ans = getAnswer(q.id);
            return (
              <div key={q.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 20, height: 20, borderRadius: 10, background: `${C}18`, color: C, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{i + 1}</span>
                  {q.text}
                </span>
                <span style={{ fontSize: 15, fontWeight: 600, color: ans?.value ? '#0E1116' : '#C9C5BA', paddingLeft: 26 }}>
                  {ans?.value || (preCheck.status === 'submitted' ? '—' : tP('noAnswerYet'))}
                </span>
                {i < questions.length - 1 && <div style={{ height: 1, background: '#F1F1F3', marginTop: 6 }} />}
              </div>
            );
          })}
          {preCheck.client_note && (
            <div style={{ padding: '12px 14px', borderRadius: 16, background: '#FFF7ED', border: '1px solid #FED7AA', marginTop: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#B45309', display: 'block', marginBottom: 4 }}>{tP('detailClientNote')}</span>
              <span style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.5, color: '#0E1116' }}>{preCheck.client_note}</span>
            </div>
          )}
        </Pod>

        {/* Images pod */}
        <Pod open={openPod === 'media'} onToggle={() => togglePod('media')} title={`${tP('detailMediaTitle')} (${media.length})`} icon={
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C} strokeWidth="2.2" strokeLinecap="round"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>
        }>
          {media.length === 0 ? (
            <span style={{ fontSize: 14, color: '#8A8E95' }}>{tP('detailNoMedia')}</span>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {media.map((m, i) => (
                <button key={m.id} type="button" onClick={() => setLightbox(i)}
                  style={{ aspectRatio: '1', border: 0, padding: 0, borderRadius: 14, overflow: 'hidden', cursor: 'pointer', background: '#F1F1F3' }}>
                  {m.mime_type?.startsWith('image/')
                    ? <img src={m.public_url} alt={m.file_name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    : <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#8A8E95" strokeWidth="2" strokeLinecap="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
                        <span style={{ fontSize: 10, color: '#8A8E95', fontWeight: 600 }}>{tP('video')}</span>
                      </div>
                  }
                </button>
              ))}
            </div>
          )}
        </Pod>
      </div>

      {/* ── Context menu ──────────────────────────────────────────────────── */}
      <BottomSheet
        isOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={preCheck.title}
        actions={[
          { icon: Eye, label: tP('actionPreview'), onClick: () => window.open(`${preCheckLink(preCheck)}?preview=1`, '_blank') },
          ...(preCheck.status === 'pending' ? [{ icon: Send, label: tP('resendTitle'), onClick: () => setSending(true) }] : []),
          { icon: ClipboardList, label: tP('actionCreateSurvey'), onClick: () => router.push(p(newDocumentPath('survey', { title: preCheck.title, jobId: preCheck.job_id, collectiveId: preCheck.collective_id, preCheckId: preCheck.id }))) },
          { icon: FileText,      label: tP('actionCreateOffer'),  onClick: () => router.push(p(newDocumentPath('quote', { title: preCheck.title, jobId: preCheck.job_id, collectiveId: preCheck.collective_id, preCheckId: preCheck.id }))) },
        ]}
        onDelete={() => setConfirmDelete(true)}
      />

      {sending && <PreCheckSendSheet preCheck={preCheck} onClose={() => setSending(false)} />}

      {/* ── Confirm delete ────────────────────────────────────────────────── */}
      {confirmDelete && (
        <Sheet onClose={() => setConfirmDelete(false)} maxHeight="55svh"
          footer={
            <div style={{ display: 'flex', gap: 10, width: '100%' }}>
              <button type="button" onClick={() => setConfirmDelete(false)}
                style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: 'var(--m-ink)', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
                {tc('cancel')}
              </button>
              <button type="button" onClick={handleDelete} disabled={declining}
                style={{ flex: 1, height: 60, border: 0, borderRadius: 30, background: '#B91C1C', color: '#fff', fontSize: 16, fontWeight: 700, cursor: declining ? 'default' : 'pointer', opacity: declining ? 0.6 : 1 }}>
                {tP('declineConfirmBtn')}
              </button>
            </div>
          }
        >
          <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 23, fontWeight: 700, color: '#0E1116' }}>{tP('declineConfirmTitle')}</span>
          <span style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.5, color: '#4A4F57' }}>{tP('declineConfirmBody')}</span>
          {deleteError && <span role="alert" style={{ fontSize: 14, fontWeight: 700, color: 'var(--m-danger)' }}>{deleteError}</span>}
        </Sheet>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
