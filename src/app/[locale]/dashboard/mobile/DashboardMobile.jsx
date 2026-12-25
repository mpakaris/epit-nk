'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { formatMoney } from '@/lib/constants';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';
import useOnline from '@/hooks/useOnline';

import PageHeader from '@/components/mobile/pods/PageHeader';
import Dock from '@/components/mobile/pods/Dock';
import WeekCalendar from '@/components/mobile/pods/WeekCalendar';
import PodStack from '@/components/mobile/pods/PodStack';
import { CreateSheet, NotifSheet, /* MessagesSheet, */ MenuSheet, DaySheet, ProjectPickerSheet } from '@/components/mobile/pods/Sheets';
import { AlertModal } from '@/components/Modal';
import { ReadOnlyUpgradeMobileProvider } from '@/context/ReadOnlyUpgradeContext';
import { useReadOnlyUpgrade } from '@/hooks/useReadOnlyUpgrade';
import { isEffectivePremium } from '@/lib/subscriptionLimits';
import Sheet from '@/components/mobile/Sheet';
import JarvisSheet from '@/components/mobile/JarvisSheet';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';
import NewAppointmentModal from '@/components/NewAppointmentModal';
import InvoiceCapture from '@/components/mobile/pods/InvoiceCapture';
import { invoiceTargets } from '@/lib/invoiceProjects';

// ─── Shared card shadow for white cards on dark body ──────────────────────────
const CARD_SHADOW = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.70), 0 3px 6px -2px rgba(0,0,0,0.30)';

// ─── Compact "Folytasd" row card ──────────────────────────────────────────────
function ContinueCard({ title, meta, type, badge, onClick }) {
  const TYPE_COLOR = {
    survey: 'var(--m-survey)',
    quote:  'var(--m-offer)',
    project:'var(--m-project)',
  };
  const accent = TYPE_COLOR[type] || 'var(--m-ink)';
  return (
    <button
      onClick={onClick}
      style={{
        padding: 0, border: 0, textAlign: 'left', cursor: 'pointer', width: '100%',
        borderRadius: 26, background: '#fff', boxShadow: CARD_SHADOW,
        display: 'flex', alignItems: 'stretch', overflow: 'hidden',
      }}
      aria-label={title}
    >
      <span style={{ flexShrink: 0, width: 8, background: accent }} />
      <span style={{ flex: 1, minWidth: 0, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <b style={{ fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</b>
          {meta && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{meta}</span>}
        </span>
        {badge && (
          <span style={{
            flexShrink: 0, padding: '0 8px', height: 22, borderRadius: 'var(--radius-pill)',
            fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.03em',
            display: 'inline-flex', alignItems: 'center',
            background: 'var(--m-neutral-bg)', color: 'var(--m-neutral-text)',
          }}>
            {badge}
          </span>
        )}
      </span>
    </button>
  );
}

// ─── Compact stat card ────────────────────────────────────────────────────────
function StatMini({ label, value, sub }) {
  return (
    <div style={{
      flex: 1, minWidth: 0,
      padding: '10px 12px',
      borderRadius: 18,
      background: '#fff',
      boxShadow: CARD_SHADOW,
      display: 'flex', flexDirection: 'column', gap: 2,
    }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{label}</span>
      <span style={{ fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontWeight: 700, fontSize: 20, letterSpacing: '-0.02em', color: 'var(--m-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</span>
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--m-ink-2)' }}>{sub}</span>
    </div>
  );
}

// ─── Activity row ─────────────────────────────────────────────────────────────
function ActivityRow({ icon: Icon, iconBg, iconColor, title, meta, amount, isLast }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: '1px solid var(--m-line)' }}>
      <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: iconBg, color: iconColor, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {Icon}
      </span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
        <b style={{ fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</b>
        {meta && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{meta}</span>}
      </span>
      {amount != null && (
        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 14, color: 'var(--m-ink)', flexShrink: 0 }}>{amount}</span>
      )}
    </span>
  );
}

// ─── Section header row (title + "Összes →" button) ──────────────────────────
function SectionHeader({ icon, title, onViewAll, tAll }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 20, fontWeight: 700, color: 'var(--m-ink)' }}>
        {icon}
        {title}
      </span>
      <button
        onClick={onViewAll}
        style={{ minHeight: 44, padding: '0 6px', border: 0, background: 'transparent', color: 'var(--m-ink)', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
      >
        {tAll} →
      </button>
    </span>
  );
}

// ─── Latest list row (compact white card) ────────────────────────────────────
function LatestRow({ title, meta, accent, badge, badgeBg, badgeColor, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: 0, border: 0, textAlign: 'left', cursor: 'pointer', width: '100%',
        borderRadius: 26, background: '#fff', boxShadow: CARD_SHADOW,
        display: 'flex', alignItems: 'stretch', overflow: 'hidden',
      }}
    >
      <span style={{ flexShrink: 0, width: 8, background: accent }} />
      <span style={{ flex: 1, minWidth: 0, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <b style={{ fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</b>
          {meta && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{meta}</span>}
        </span>
        {badge && (
          <span style={{ height: 26, padding: '0 10px', borderRadius: 13, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', background: badgeBg || 'var(--m-neutral-bg)', color: badgeColor || 'var(--m-neutral-text)', flexShrink: 0 }}>
            {badge}
          </span>
        )}
      </span>
    </button>
  );
}

// ─── Empty state: big coloured create tiles ────────────────────────────────────
function EmptyCreateTile({ color, icon, title, desc, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        border: 0, borderRadius: 26, background: color, color: '#fff',
        padding: 14, textAlign: 'left', display: 'flex', alignItems: 'center',
        gap: 14, minHeight: 76, width: '100%', cursor: 'pointer',
      }}
    >
      <span style={{ flexShrink: 0, width: 48, height: 48, borderRadius: 24, background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </span>
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <b style={{ fontSize: 18 }}>{title}</b>
        <span style={{ fontSize: 13, fontWeight: 600, opacity: 0.9 }}>{desc}</span>
      </span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
    </button>
  );
}

// ─── Empty "createFirst" row (white card, inviting to create) ─────────────────
function CreateFirstRow({ iconBg, iconColor, icon, title, desc, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: '100%', minHeight: 64, boxSizing: 'border-box', padding: '10px 14px',
        border: 0, borderRadius: 22, background: '#fff', color: 'var(--m-ink)',
        textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12,
        fontSize: 16, fontWeight: 700, cursor: 'pointer',
        boxShadow: CARD_SHADOW,
      }}
    >
      <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: iconBg, color: iconColor, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </span>
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
        <b>{title}</b>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{desc}</span>
      </span>
    </button>
  );
}

// ─── Invitation / transfer bottom sheet ───────────────────────────────────────
function InvSheet({ invitations, onGoCollectives, onClose, t }) {
  return (
    <Sheet
      onClose={onClose}
      ariaLabel={t('invListTitle')}
      maxHeight="96svh"
      footer={
        <>
          <button onClick={onGoCollectives} style={{ height: 60, border: 0, borderRadius: 30, background: 'var(--m-ink)', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>{t('openCollectivesBtn')}</button>
          <button onClick={onClose} style={{ height: 60, border: 0, borderRadius: 30, background: 'var(--m-sheet-btn)', color: 'var(--m-ink)', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>{t('closeBtn')}</button>
        </>
      }
    >
      <span style={{ fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 25, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('invListTitle')}</span>
      {invitations.map((inv, i) => (
        <span key={i} style={{ width: '100%', minHeight: 72, boxSizing: 'border-box', padding: '10px 14px', borderRadius: 22, background: '#fff', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 1px 0 rgba(14,17,22,.05),0 12px 22px -18px rgba(14,17,22,.35)' }}>
          <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: 'var(--m-ws-cobalt)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 8a3 3 0 106 0 3 3 0 10-6 0M3 20c0-3 2.7-5 6-5M21 20c0-3-2.7-5-6-5M7 20c0-2.2 2.2-4 5-4s5 1.8 5 4"/></svg>
          </span>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
            <b>{inv.collective_name}</b>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{t('invitedBy', { name: inv.inviter_name || t('unknown') })}</span>
          </span>
        </span>
      ))}
    </Sheet>
  );
}

function TransferSheet({ transfers, onGoCollectives, onClose, t }) {
  return (
    <Sheet
      onClose={onClose}
      ariaLabel={t('trListTitle')}
      maxHeight="96svh"
      footer={
        <>
          <button onClick={onGoCollectives} style={{ height: 60, border: 0, borderRadius: 30, background: 'var(--m-ink)', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>{t('trDecision')}</button>
          <button onClick={onClose} style={{ height: 60, border: 0, borderRadius: 30, background: 'var(--m-sheet-btn)', color: 'var(--m-ink)', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>{t('closeBtn')}</button>
        </>
      }
    >
      <span style={{ fontFamily: 'var(--font-heading, "Bricolage Grotesque", sans-serif)', fontSize: 25, fontWeight: 700, lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('trListTitle')}</span>
      {transfers.map((tr, i) => (
        <span key={i} style={{ width: '100%', minHeight: 72, boxSizing: 'border-box', padding: '10px 14px', borderRadius: 22, background: '#fff', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 1px 0 rgba(14,17,22,.05),0 12px 22px -18px rgba(14,17,22,.35)' }}>
          <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: 'var(--m-warn-bg)', color: 'var(--m-warn)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>
          </span>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
            <b>{tr.document_title}</b>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{t('requestedBy', { name: tr.requester?.display_name || t('unknown') })}</span>
          </span>
        </span>
      ))}
    </Sheet>
  );
}

// ─── Quote status badge config ────────────────────────────────────────────────
const QUOTE_BADGE = {
  draft:    { bg: 'var(--m-neutral-bg)', color: 'var(--m-neutral-text)' },
  sent:     { bg: 'var(--m-warn-bg)',    color: 'var(--m-warn)' },
  accepted: { bg: 'var(--m-ok-bg)',      color: 'var(--m-ok)' },
  rejected: { bg: 'var(--m-danger-bg)', color: 'var(--m-danger)' },
};

// ─── SVG icons (inline, no dependency) ───────────────────────────────────────
const IcoReceipt = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/></svg>
);
const IcoDiary = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11"/></svg>
);
const IcoHammer = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 12l-8.5 8.5a2.12 2.12 0 01-3-3l8.5-8.5M17.5 7L20 9.5M9 7l5 5M2.5 11.5L7 7M14.5 2.5L19 7"/></svg>
);
const IcoRuler = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 17L17 3l4 4L7 21zM8 12l2 2M11 9l2 2M14 6l2 2"/></svg>
);
const IcoDoc = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h7l4 4v14H7zM14 3v5h4M10 13h5M10 17h5"/></svg>
);
const IcoFolder = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h6l2 2h10v11H3z"/></svg>
);
const IcoPlus = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
);
const IcoActivity = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>
);

// ─── Main component ────────────────────────────────────────────────────────────
// MESSAGING DISABLED — restore when messaging is re-introduced
// function relativeTime(isoStr, locale = 'hu') { ... }

function DashboardMobileInner({ currentUser }) {
  const tPods = useTranslations('mobilePods');
  const tDash = useTranslations('dashboard');
  const tColl = useTranslations('collectives');
  const router = useRouter();
  // const locale = useLocale(); // MESSAGING DISABLED
  const {
    projects, quotes, surveys, clients, collectives, quoteEntries, quoteSections,
    activeCollectiveId, setActiveContext,
    isDemoMode, userCurrency,
    loading, dataReady, contextSwitching, refreshSupabaseData, refreshCollectives,
    currentUser: appUser,
    impersonating,
    logout,
  } = useApp();
  const { openUpgrade, openContactOwner } = useReadOnlyUpgrade();
  const activeColl = (collectives || []).find(c => c.collective_id === activeCollectiveId);
  const premium    = isEffectivePremium(appUser || {});
  const isFrozen   = activeColl?.status === 'frozen';
  const { allowed: canUseAI } = useFeatureGate('ai_prompts');
  const { allowed: canCreate, effectiveTier } = useFeatureGate('document_create');
  const [aiUpgradeOpen, setAiUpgradeOpen] = useState(false);

  const p = (path) => isDemoMode ? `/demo${path}` : path;
  const fmt = (n) => formatMoney(n, userCurrency);

  const [preChecks, setPreChecks] = useState([]);
  const [jobs, setJobs] = useState([]); // renamed project cards
  const [appointments, setAppointments] = useState([]);
  const [sheet, setSheet] = useState(null); // 'create'|'notifications'|'menu'|'day'|'inv'|'tr'|'pick-project'|'jarvis'
  const [dayData, setDayData] = useState({ date: null, events: [] });
  const [pickTarget, setPickTarget]   = useState(null); // 'invoice' | 'diary'
  const [alertModal, setAlertModal]   = useState(null); // { title, message } | null
  const [compact,    setCompact]      = useState(false);

  // MESSAGING DISABLED — restore when messaging is re-introduced
  // const [msgCount,   setMsgCount]   = useState(0);
  // const [msgThreads, setMsgThreads] = useState(null);

  // Active pod = current active context. Personal = null.
  const activePodId = activeCollectiveId || 'personal';


  // Other screens (and the client portal) change statuses without updating AppContext,
  // so reload on opening the dashboard and when the app returns to the foreground.
  const refreshRef = useRef(refreshSupabaseData);
  useEffect(() => { refreshRef.current = refreshSupabaseData; });
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') refreshRef.current?.(); };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  // The included collective is created by GET /api/collectives when it is missing, and the context
  // loads workspaces only at app start. Ask once here so it shows without visiting Kollektívák.
  const askedForCollective = useRef(false);
  useEffect(() => {
    if (isDemoMode || askedForCollective.current) return;
    if ((collectives || []).some(c => c.is_inclusive && c.role === 'owner')) return;
    askedForCollective.current = true;
    fetch('/api/collectives', { cache: 'no-store' })
      .then(res => (res.ok ? refreshCollectives() : null))
      .catch(() => {});
  }, [isDemoMode, collectives, refreshCollectives]);

  // Pending banners
  const [pendingInvitations, setPendingInvitations] = useState([]);
  const [pendingTransfers, setPendingTransfers] = useState([]);

  // In-app notifications
  const [notifList,    setNotifList]    = useState([]);
  const [notifUnread,  setNotifUnread]  = useState(0);

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 48);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (isDemoMode) return;
    fetch('/api/collectives/my-invitations')
      .then(r => r.ok ? r.json() : { invitations: [] })
      .then(d => setPendingInvitations(d.invitations || []))
      .catch(() => {});
    fetch('/api/transfer-requests')
      .then(r => r.ok ? r.json() : { requests: [] })
      .then(d => setPendingTransfers(d.requests || []))
      .catch(() => {});
    fetch('/api/notifications')
      .then(r => r.ok ? r.json() : { unreadCount: 0, notifications: [] })
      .then(d => { setNotifUnread(d.unreadCount ?? 0); setNotifList(d.notifications ?? []); })
      .catch(() => {});
  }, [isDemoMode]);

  const handleMarkNotifRead = (id) => {
    setNotifList(prev => prev.map(n => n.id === id ? { ...n, read_at: n.read_at || new Date().toISOString() } : n));
    setNotifUnread(prev => Math.max(0, prev - 1));
    fetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [id] }) }).catch(() => {});
  };

  const handleMarkAllNotifsRead = () => {
    setNotifList(prev => prev.map(n => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
    setNotifUnread(0);
    fetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ all: true }) }).catch(() => {});
  };

  // Refresh notifications whenever the notifications sheet is opened
  useEffect(() => {
    if (sheet !== 'notifications' || isDemoMode) return;
    fetch('/api/notifications')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d) { setNotifUnread(d.unreadCount ?? 0); setNotifList(d.notifications ?? []); } })
      .catch(() => {});
  }, [sheet, isDemoMode]);

  // MESSAGING DISABLED — restore both effects when messaging is re-introduced
  // useEffect(() => {
  //   if (isDemoMode) return;
  //   const doFetch = () =>
  //     fetch('/api/messages/unread-count')
  //       .then(r => r.ok ? r.json() : null)
  //       .then(d => { if (d) setMsgCount(d.count ?? 0); })
  //       .catch(() => {});
  //   doFetch();
  //   window.addEventListener('epitek:msg-read', doFetch);
  //   return () => window.removeEventListener('epitek:msg-read', doFetch);
  // }, [isDemoMode]);
  //
  // useEffect(() => {
  //   if (sheet !== 'messages' || isDemoMode) return;
  //   fetch('/api/threads?all=1')
  //     .then(r => r.ok ? r.json() : { threads: [] })
  //     .then(d => {
  //       const transformed = (d.threads || []).map(thread => {
  //         const name = thread.type === 'direct'
  //           ? (thread.other_name || '—')
  //           : (thread.client_name || '—');
  //         return {
  //           name,
  //           initials: name.slice(0, 2).toUpperCase(),
  //           preview:  thread.last_message?.body || '',
  //           time:     relativeTime(thread.last_message?.created_at || thread.created_at, locale),
  //           unread:   thread.unread_count || 0,
  //           threadId: thread.id,
  //           avatarBg: thread.unread_count > 0 ? 'var(--m-ink)' : '#EFEDE6',
  //           avatarFg: thread.unread_count > 0 ? '#fff' : 'var(--m-ink)',
  //         };
  //       });
  //       setMsgThreads(transformed);
  //     })
  //     .catch(() => setMsgThreads([]));
  // }, [sheet, isDemoMode, locale]);

  // Per-workspace data snapshot — preserved across context switches so pods
  // never flash to 0 while AppContext refetches for the newly active workspace.
  const wsSnapshot = useRef({});

  // Switch active workspace when pod is tapped
  const handleActivate = useCallback((id) => {
    setActiveContext(id === 'personal' ? null : id);
  }, [setActiveContext]);

  // Pre-checks and appointments are not in the context. Both routes answer for the signed-in
  // user, so while impersonating they would show the superadmin's own data: skip them.
  const loadAppointments = useCallback(() => {
    if (isDemoMode || impersonating) return;
    fetch('/api/appointments?all=1')
      .then(res => (res.ok ? res.json() : null))
      .then(data => data && setAppointments(data.appointments || []))
      .catch(() => {});
  }, [isDemoMode, impersonating]);

  const loadCardData = useCallback(() => {
    if (isDemoMode || impersonating) return;
    fetch('/api/pre-checks?all=1')
      .then(res => (res.ok ? res.json() : null))
      .then(data => data && setPreChecks(data.pre_checks || []))
      .catch(() => {});
    fetch('/api/jobs')
      .then(res => (res.ok ? res.json() : null))
      .then(data => data && setJobs(data.jobs || []))
      .catch(() => {});
  }, [isDemoMode, impersonating]);

  useEffect(() => {
    if (!dataReady || isDemoMode || impersonating) return;
    loadAppointments();
    loadCardData();
  }, [dataReady, isDemoMode, impersonating, loadAppointments, loadCardData]);

  // A rename changes the card and its documents
  const handleRenamed = () => { loadCardData(); refreshSupabaseData?.(); };

  // Build workspace list for PodStack
  const workspaces = [
    {
      id: 'personal',
      isPersonal: true,
      name: tPods('personal'),
      sub: tPods('personalSub'),
      surveys:  surveys.filter(s => !s.collective_id),
      quotes:   quotes.filter(q => !q.collective_id),
      projects: projects.filter(proj => !proj.collective_id),
      clients,
      members: [],
      canCreate: true,
    },
    ...(collectives || []).map(col => {
      const memberRole = col.role;
      return {
        id: col.collective_id,
        isPersonal: false,
        _colorSlot: col.color_slot,
        _role: memberRole,
        name: col.name,
        sub: `${tPods('collective')} · ${memberRole === 'owner' ? tPods('roleOwner') : memberRole === 'admin' ? tPods('roleAdmin') : tPods('roleContributor')}`,
        surveys:  surveys.filter(s => s.collective_id === col.collective_id),
        quotes:   quotes.filter(q => q.collective_id === col.collective_id),
        projects: projects.filter(proj => proj.collective_id === col.collective_id),
        clients,
        members: col.members || [],
        canCreate: memberRole === 'owner' || memberRole === 'admin',
        status: col.status || 'active',
      };
    }),
  ];

  // The context holds only the active workspace's documents
  const isLive = (ws) => !contextSwitching && ws.id === activePodId;

  useEffect(() => {
    workspaces.filter(isLive).forEach(ws => {
      wsSnapshot.current[ws.id] = { surveys: ws.surveys, quotes: ws.quotes, projects: ws.projects };
    });
  }); // intentionally no deps — run after every render so snapshot stays current

  // Other pods show their last snapshot; never mix it with live arrays, or deleted documents reappear
  const stableWorkspaces = workspaces.map(ws => {
    if (isLive(ws)) return { ...ws, isLoading: false };
    const snap = wsSnapshot.current[ws.id];
    return snap ? { ...ws, ...snap, isLoading: false } : { ...ws, surveys: [], quotes: [], projects: [], isLoading: true };
  });

  const activePod = stableWorkspaces.find(w => w.id === activePodId) || stableWorkspaces[0];
  const activeColors = activePod?.isPersonal ? PERSONAL_COLOR : podColor(activePod?.id || '');

  // Week strip: project deadlines and appointments
  const calendarEvents = [
    ...(projects || []).filter(proj => proj.deadline).map(proj => (
      { date: proj.deadline, title: proj.name, dot: 'var(--m-ws-cobalt)', name: tPods('personal'), time: '' }
    )),
    ...appointments.map(a => {
      const coll = (collectives || []).find(c => c.collective_id === a.collective_id);
      return {
        date: a.date,
        title: a.title,
        time: a.time?.slice(0, 5) || '',
        dot: coll ? podColor(coll.color_slot ?? coll.collective_id).bg : 'var(--m-appointment)',
        name: coll?.name || tPods('personal'),
      };
    }),
  ];

  const openDay = (date, events) => {
    setDayData({ date, events });
    setSheet('day');
  };

  const guardedNavigate = useCallback((rawPath) => {
    setSheet(null);
    // In a collective workspace: role check trumps subscription check.
    // Contributors can add/edit their own entries but cannot create documents.
    if (activeCollectiveId && activeColl && activeColl.role !== 'owner' && activeColl.role !== 'admin') {
      setAlertModal({ title: tPods('contributorCannotCreate'), message: tPods('contributorCannotCreateMsg') });
      return;
    }
    if (isFrozen) { openContactOwner(); return; }
    // Pre-check stays Premium; documents and clients follow the create gate.
    const needsUpgrade = rawPath.includes('mode=precheck') ? !premium : !canCreate;
    if (needsUpgrade) { openUpgrade(); return; }
    router.push(isDemoMode ? `/demo${rawPath}` : rawPath);
  }, [activeCollectiveId, activeColl, isFrozen, premium, canCreate, openContactOwner, openUpgrade, isDemoMode, router, tPods]);

  // Active projects eligible for invoice/diary creation.
  // Basic users: restricted to the seed project (the free starter project).
  // Premium/Trial: all non-closed projects.
  const activeProjects = (projects || []).filter(pr => {
    if (pr.done_at || pr.closed_at || pr.status === 'closed' || pr.status === 'expired') return false;
    if (effectiveTier === 'free' && !pr.is_seed) return false;
    return true;
  });

  // Projects the quick invoice can go to. Free is limited to the starter project in the personal
  // workspace only: in a collective the server lets members add invoices to its projects.
  // The camera books on any workspace's project, so it does not depend on the open Pod
  const canCapture = contextSwitching || (collectives || []).length > 0 || invoiceTargets(projects, { tier: effectiveTier }).length > 0;

  const handleProjectPick = useCallback((project, target) => {
    const route = target === 'invoice'
      ? `/projektek/${project.id}?sheet=invoice`
      : `/projektek/${project.id}?sheet=diary`;
    router.push(isDemoMode ? `/demo${route}` : route);
    setPickTarget(null);
  }, [isDemoMode, router]);

  const makeDocumentHandler = useCallback((target) => () => {
    setSheet(null);
    if (activeColl?.status === 'not_activated') {
      setAlertModal({ title: tPods('activationRequiredCreate'), message: tPods('activationRequiredCreateMsg') });
      return;
    }
    if (activeProjects.length === 0) {
      setAlertModal({ title: tPods('noActiveProjectsCreate'), message: tPods('noActiveProjectsCreateMsg') });
      return;
    }
    if (activeProjects.length === 1) {
      handleProjectPick(activeProjects[0], target);
      return;
    }
    setPickTarget(target);
    setSheet('pick-project');
  }, [activeColl, activeProjects, handleProjectPick, tPods]);

  const handleDiaryTap    = useMemo(() => makeDocumentHandler('diary'),   [makeDocumentHandler]);

  const handleCreateIn = useCallback((wsId, cat) => {
    const routes = { survey: '/felmeres/uj', quote: '/ajanlatok/uj', project: '/projektek/uj' };
    if (cat && routes[cat]) {
      const ws = wsId && wsId !== 'personal' ? `?ws=${wsId}` : '';
      guardedNavigate(`${routes[cat]}${ws}`);
    } else {
      setSheet('create');
    }
  }, [guardedNavigate]);

  const online = useOnline();


  // ── Loading skeleton ────────────────────────────────────────────────────────
  if (loading || !dataReady) {
    return (
      <div className="pod-screen m-screen-1" style={{ padding: 'calc(env(safe-area-inset-top) + 70px) 16px 160px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {[1, 0].map((_, i) => (
          <div key={i} style={{ borderRadius: 28, overflow: 'hidden' }}>
            <div style={{ height: 72, background: 'rgba(14,17,22,0.1)', animation: 'pulse 1.5s ease-in-out infinite' }} />
            {i === 0 && (
              <div style={{ background: 'rgba(14,17,22,0.06)', padding: '16px' }}>
                {[160, 100, 100].map((h, j) => (
                  <div key={j} style={{ height: h, borderRadius: 22, background: 'rgba(14,17,22,0.08)', animation: 'pulse 1.5s ease-in-out infinite', animationDelay: `${j * 100}ms`, marginBottom: 12 }} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  // ── Main render ─────────────────────────────────────────────────────────────
  return (
    <div className="pod-screen m-screen-1">
      {/* Top header */}
      <PageHeader
        onMessages={() => setSheet('messages')}
        onNotifications={() => setSheet('notifications')}
        onMenu={() => setSheet('menu')}
        msgCount={0}
        notifCount={notifUnread}
        compact={compact}
      />

      {/* Scrollable body */}
      <div style={{ padding: 'calc(env(safe-area-inset-top) + 70px) 16px 160px', display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Workspace status shown inside the pod (PodStack), not on the dashboard */}

        {/* Offline banner */}
        {!online && (
          <div style={{ padding: '12px 16px', borderRadius: 20, background: 'var(--m-warn-bg)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--m-warn)" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}>
              <path d="M1 1l22 22M16.72 11.06A10.94 10.94 0 0119 12.55M5 12.55a10.94 10.94 0 015.17-2.39M10.71 5.05A16 16 0 0122.56 9M1.42 9a15.91 15.91 0 014.7-2.88M8.53 16.11a6 6 0 016.95 0M12 20h.01"/>
            </svg>
            <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: 'var(--m-warn)' }}>{tPods('offlineMsg')}</span>
            <button type="button" onClick={() => window.location.reload()} style={{ height: 36, padding: '0 14px', border: 0, borderRadius: 18, background: 'var(--m-warn)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
              {tPods('offlineRetry')}
            </button>
          </div>
        )}

        {/* Payment grace period warning */}
        {(() => {
          const g = currentUser?.subscription_grace_until;
          if (!g) return null;
          const daysLeft = Math.max(0, Math.ceil((new Date(g) - Date.now()) / 86400000));
          if (daysLeft <= 0) return null;
          return (
            <button onClick={() => router.push(p('/elofizetes'))} style={{ padding: '12px 14px', border: 0, textAlign: 'left', cursor: 'pointer', width: '100%', borderRadius: 26, background: '#FFF7E6', color: '#78350F', display: 'flex', alignItems: 'center', gap: 12, boxShadow: CARD_SHADOW }}>
              <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: '#D97706', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              </span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
                <b style={{ fontSize: 15, color: '#92400E' }}>{tDash('graceWarningTitle')}</b>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#78350F' }}>{tDash('graceWarningMsg', { days: daysLeft })}</span>
              </span>
              <span style={{ flexShrink: 0, height: 40, padding: '0 14px', borderRadius: 20, background: '#92400E', color: '#fff', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center' }}>{tDash('graceWarningBtn')}</span>
            </button>
          );
        })()}

        {/* Invitation banner (orange card → opens sheet) */}
        {pendingInvitations.length > 0 && (
          <button
            onClick={() => setSheet('inv')}
            style={{
              padding: '12px 14px', border: 0, textAlign: 'left', cursor: 'pointer', width: '100%',
              borderRadius: 26, background: 'var(--m-ws-orange-tint)', color: 'var(--m-ink)',
              display: 'flex', flexDirection: 'column', gap: 10,
              boxShadow: CARD_SHADOW,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: 'var(--m-ws-orange)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 8a3 3 0 106 0 3 3 0 10-6 0M3 20c0-3 2.7-5 6-5M21 20c0-3-2.7-5-6-5M7 20c0-2.2 2.2-4 5-4s5 1.8 5 4"/></svg>
              </span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
                <b style={{ fontSize: 15 }}>
                  {pendingInvitations.length === 1
                    ? tDash('invitedSingle', { name: pendingInvitations[0].collective_name })
                    : tDash('invitedMultiple', { count: pendingInvitations.length })}
                </b>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>
                  {pendingInvitations.length === 1 ? tDash('invitedBy', { name: pendingInvitations[0].inviter_name || tDash('unknown') }) : ''}
                </span>
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <span style={{ height: 40, padding: '0 14px', borderRadius: 20, background: 'var(--m-ink)', color: '#fff', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center' }}>{tDash('view')}</span>
            </div>
          </button>
        )}

        {/* Transfer banner (orange card → opens sheet) */}
        {pendingTransfers.length > 0 && (
          <button
            onClick={() => setSheet('tr')}
            style={{
              padding: '12px 14px', border: 0, textAlign: 'left', cursor: 'pointer', width: '100%',
              borderRadius: 26, background: 'var(--m-ws-orange-tint)', color: 'var(--m-ink)',
              display: 'flex', alignItems: 'center', gap: 12,
              boxShadow: CARD_SHADOW,
            }}
          >
            <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: 'var(--m-ws-orange)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>
            </span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
              <b style={{ fontSize: 15 }}>
                {pendingTransfers.length === 1
                  ? tDash('transferSingle', { title: pendingTransfers[0].document_title })
                  : tDash('transferMultiple', { count: pendingTransfers.length })}
              </b>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>
                {pendingTransfers.length === 1 ? tDash('requestedBy', { name: pendingTransfers[0].requester?.display_name || tDash('unknown') }) : ''}
              </span>
            </span>
            <span style={{ flexShrink: 0, height: 40, padding: '0 14px', borderRadius: 20, background: 'var(--m-ink)', color: '#fff', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center' }}>{tDash('view')}</span>
          </button>
        )}

        {/* Weekly calendar */}
        <WeekCalendar events={calendarEvents} onDayPress={openDay} />

        {/* Pod stack — split into owned (personal + owner) and member sections */}
        {stableWorkspaces.filter(ws => ws.isPersonal || ws._role === 'owner' || ws._role === 'admin').length > 0 && (() => {
          const ownedWS  = stableWorkspaces.filter(ws => ws.isPersonal || ws._role === 'owner' || ws._role === 'admin');
          const memberWS = stableWorkspaces.filter(ws => !ws.isPersonal && ws._role !== 'owner' && ws._role !== 'admin');
          const ownedActiveId  = ownedWS.some(ws => ws.id === activePodId)  ? activePodId : null;
          const memberActiveId = memberWS.some(ws => ws.id === activePodId) ? activePodId : null;
          const slStyle = { fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--m-ink-2)' };
          return (
            <>
              <span style={{ ...slStyle, marginTop: 8 }}>{tPods('workspacesTitle')}</span>
              <PodStack workspaces={ownedWS} activeId={ownedActiveId} onActivate={handleActivate} onCreateIn={handleCreateIn} userCurrency={userCurrency} quoteEntries={quoteEntries} quoteSections={quoteSections} preChecks={preChecks} jobs={jobs} onRenamed={handleRenamed} />
              {memberWS.length > 0 && (
                <>
                  <span style={{ ...slStyle, marginTop: 16 }}>{tColl('invitedTo')}</span>
                  <PodStack workspaces={memberWS} activeId={memberActiveId} onActivate={handleActivate} onCreateIn={handleCreateIn} userCurrency={userCurrency} quoteEntries={quoteEntries} quoteSections={quoteSections} preChecks={preChecks} jobs={jobs} onRenamed={handleRenamed} />
                </>
              )}
            </>
          );
        })()}

        {/* Quick-link tiles */}
        <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--m-ink-2)', marginTop: 8 }}>{tPods('quicklinks')}</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {[
            { key: 'clients',     label: tPods('clients'),       path: '/ugyfelek',   bg: '#881337', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6M16 5a3.5 3.5 0 010 7M18 14c2.2.6 3.5 2.6 3.5 6"/></svg> },
            { key: 'collectives', label: tPods('myCollectives'), path: '/kollektivak', bg: '#1E3A8A', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="6" r="3"/><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 7.5L6 14M15 7.5L18 14M9 17h6"/></svg> },
            { key: 'templates',   label: tPods('templates'),     path: '/sablonok',   bg: '#7C2D12', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg> },
            { key: 'calendar',    label: tPods('calendar'),      path: '/naptar',     bg: 'var(--m-appointment)', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg> },
            { key: 'profile',     label: tPods('myProfile'),     path: '/profil',     bg: '#1C1A17', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg> },
            { key: 'sub',         label: tPods('subscription'),  path: '/elofizetes', bg: '#3B0764', icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg> },
          ].map(({ key, label, path, icon, bg }) => (
            <Link key={key} href={p(path)} style={{ textDecoration: 'none' }}>
              <div style={{ position: 'relative', overflow: 'hidden', background: bg, borderRadius: 22, padding: '14px 10px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, boxShadow: CARD_SHADOW, minHeight: 88 }}>
                <span aria-hidden="true" style={{ position: 'absolute', right: -18, top: -18, width: 72, height: 72, borderRadius: 36, background: 'rgba(255,255,255,0.12)', pointerEvents: 'none' }} />
                <div style={{ position: 'relative', width: 44, height: 44, borderRadius: 15, background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0 }}>
                  {icon}
                </div>
                <span style={{ position: 'relative', fontSize: 12, fontWeight: 700, color: '#fff', textAlign: 'center', lineHeight: 1.25 }}>{label}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* JARVIS floating button — appears when compact (full header scrolled away).
          Only shown for Premium users (ai_prompts gate). */}
      {aiUpgradeOpen && <UpgradePrompt target="premium" isOpen={aiUpgradeOpen} onClose={() => setAiUpgradeOpen(false)} />}
      {false && (
        <button
          onClick={() => canUseAI ? setSheet('jarvis') : setAiUpgradeOpen(true)}
          aria-label="JARVIS megnyitása"
          style={{
            position: 'fixed',
            right: 20,
            bottom: `calc(96px + env(safe-area-inset-bottom))`,
            zIndex: 25,
            width: 56, height: 56, borderRadius: '50%', border: 0, cursor: 'pointer',
            background: '#1A1A2E',
            boxShadow: '0 4px 20px rgba(185,28,28,0.45), 0 2px 8px rgba(0,0,0,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            opacity: compact ? 1 : 0,
            transform: compact ? 'scale(1)' : 'scale(0.6)',
            pointerEvents: compact ? 'auto' : 'none',
            transition: 'opacity 0.25s ease, transform 0.25s ease',
          }}
        >
          {/* Iron Man eyes glow */}
          <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <path d="M6 9C6 6.2 8.2 4 11 4H21C23.8 4 26 6.2 26 9V19C26 23.5 22 28 16 28C10 28 6 23.5 6 19V9Z" fill="#B91C1C" />
            <path d="M10 4H22L23 11H9L10 4Z" fill="#991B1B" />
            <path d="M7.5 13.5L12.5 11.5V14.5L7.5 15.5Z" fill="#FCD34D" />
            <path d="M24.5 13.5L19.5 11.5V14.5L24.5 15.5Z" fill="#FCD34D" />
            <rect x="12" y="22" width="8" height="2.5" rx="1.25" fill="#FCD34D" opacity="0.5" />
          </svg>
        </button>
      )}

      {/* Floating dock */}
      <Dock
        onCreatePress={() => setSheet('create')}
        activePodColor={activeColors}
        activePodName={activePod?.name}
      />

      <InvoiceCapture available={canCapture} tier={effectiveTier} />

      {/* Sheets */}
      {sheet === 'create' && (
        <CreateSheet
          activePod={{ id: activePodId, name: activePod?.name, colors: activeColors }}
          onClose={() => setSheet(null)}
          onNavigate={guardedNavigate}
          onDiary={handleDiaryTap}
          // The demo has no calendar or client pages
          onAppointment={isDemoMode ? null : () => setSheet('appointment')}
          onClient={isDemoMode ? null : () => guardedNavigate('/ugyfelek?new=1')}
          onTemplate={isDemoMode ? null : () => guardedNavigate('/sablonok?new=1')}
        />
      )}
      <NewAppointmentModal
        isOpen={sheet === 'appointment'}
        onClose={() => { setSheet(null); refreshSupabaseData?.(); loadAppointments(); }}
      />
      {sheet === 'pick-project' && (
        <ProjectPickerSheet
          title={tPods('projectPickerTitle')}
          projects={activeProjects}
          onSelect={(proj) => handleProjectPick(proj, pickTarget)}
          onClose={() => { setSheet(null); setPickTarget(null); }}
        />
      )}
      {sheet === 'notifications' && (
        <NotifSheet
          notifications={notifList}
          onMarkRead={handleMarkNotifRead}
          onMarkAllRead={handleMarkAllNotifsRead}
          onClose={() => setSheet(null)}
        />
      )}
      {/* MESSAGING DISABLED — restore when messaging is re-introduced
      {sheet === 'messages' && (
        <MessagesSheet
          threads={msgThreads ?? []}
          loading={msgThreads === null}
          onClose={() => { setSheet(null); setMsgThreads(null); }}
        />
      )}
      */}
      {sheet === 'menu' && (
        <MenuSheet
          profile={currentUser}
          subscriptionLabel={currentUser?.subscription_tier === 'trial' ? tPods('trial') : currentUser?.subscription_tier === 'premium' ? tPods('premium') : tPods('basic')}
          onLogout={() => { setSheet(null); logout(); }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'day' && (
        <DaySheet
          events={dayData.events}
          dayTitle={dayData.date?.toLocaleDateString('hu', { weekday: 'long', day: 'numeric', month: 'long' }) || ''}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'inv' && (
        <InvSheet
          invitations={pendingInvitations}
          onGoCollectives={() => { setSheet(null); router.push(p('/kollektivak')); }}
          onClose={() => setSheet(null)}
          t={tDash}
        />
      )}
      {sheet === 'tr' && (
        <TransferSheet
          transfers={pendingTransfers}
          onGoCollectives={() => { setSheet(null); router.push(p('/kollektivak')); }}
          onClose={() => setSheet(null)}
          t={tDash}
        />
      )}
      {sheet === 'jarvis' && <JarvisSheet onClose={() => setSheet(null)} />}
      <Sheet isOpen={!!alertModal} onClose={() => setAlertModal(null)} title={alertModal?.title || ''}>
        <p style={{ fontSize: 15, color: '#5A5F68', lineHeight: 1.6, margin: 0 }}>{alertModal?.message}</p>
      </Sheet>
    </div>
  );
}

export default function DashboardMobile(props) {
  return (
    <ReadOnlyUpgradeMobileProvider>
      <DashboardMobileInner {...props} />
    </ReadOnlyUpgradeMobileProvider>
  );
}
