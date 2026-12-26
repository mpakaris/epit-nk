'use client';

/**
 * CalendarMobile — pods-design calendar page.
 * Each month is a collapsible pod (strip + expandable grid body).
 * Three consecutive months are shown; navigation shifts the window.
 */

import { useState, useMemo, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Link as LocaleLink } from '@/navigation';
import { useApp } from '@/context/AppContext';
import { formatDate, QUOTE_STATUSES } from '@/lib/constants';
import { useTranslations, useLocale } from 'next-intl';
import { Clock, FolderKanban, FileText } from 'lucide-react';

import PageHeader from '@/components/mobile/pods/PageHeader';
import Dock from '@/components/mobile/pods/Dock';
import { NotifSheet, MessagesSheet, MenuSheet } from '@/components/mobile/pods/Sheets';
import NewAppointmentModal from '@/components/NewAppointmentModal';
import { MobileWorkspaceNotActivatedBanner, MobileWorkspaceFrozenBanner } from '@/components/mobile/WorkspaceStatusBanners';
import AppointmentDetailModal from '@/components/AppointmentDetailModal';
import { apiFetch } from '@/lib/apiFetch';
import { buildEvents, buildMonthData } from '@/lib/calendarEvents';
import { monthColor, CARD_SHADOW, MonthGrid, MonthPod } from './MonthPod';

// ─── Main component ───────────────────────────────────────────────────────────
export default function CalendarMobile() {
  const t = useTranslations('calendar');
  const locale = useLocale();
  const router = useRouter();

  const { projects = [], quotes = [], clients = [], loading, projectRooms, isDemoMode, collectives, activeCollectiveId } = useApp();
  const activeColl = (collectives || []).find(c => c.collective_id === activeCollectiveId);

  const navPrefix = isDemoMode ? '/demo' : '';
  const AppLink = isDemoMode ? Link : LocaleLink;

  const [view,            setView]            = useState('grid');
  const [currentDate,     setCurrentDate]     = useState(new Date());
  const [appointments,    setAppointments]    = useState([]);
  const [activePodMonth,  setActivePodMonth]  = useState(0); // 0 = first of three shown months
  const [activeSheet,     setActiveSheet]     = useState(null);
  const [newApptOpen,     setNewApptOpen]     = useState(false);
  const [selectedApptId,  setSelectedApptId]  = useState(null);

  const fetchAppointments = useCallback(() => {
    apiFetch('/api/appointments')
      .then(r => r.ok ? r.json() : { appointments: [] })
      .then(d => setAppointments(d.appointments || []))
      .catch(() => {});
  }, []);
  useEffect(() => { fetchAppointments(); }, [fetchAppointments]);

  const today = useMemo(() => { const d = new Date(); d.setHours(0,0,0,0); return d; }, []);

  const events = useMemo(
    () => buildEvents(projects, quotes, clients, projectRooms, appointments, navPrefix),
    [projects, quotes, clients, projectRooms, appointments, navPrefix]
  );

  // Upcoming events for timeline view
  const upcomingEvents = useMemo(() =>
    events
      .filter(e => { const end = e.end || e.start; return end && end >= today; })
      .sort((a, b) => (a.start || a.end) - (b.start || b.end)),
    [events, today]
  );

  // Locale-aware month names
  const MONTHS_LOC = useMemo(() => Array.from({length: 12}, (_, i) => {
    const d = new Date(2024, i, 1);
    return new Intl.DateTimeFormat(locale === 'hu' ? 'hu-HU' : locale, { month: 'long' }).format(d);
  }), [locale]);

  // Three consecutive months starting from currentDate
  const year  = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const threeMonths = useMemo(() => [0, 1, 2].map(offset => {
    const d = new Date(year, month + offset, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  }), [year, month]);

  const threeMonthsData = useMemo(() =>
    threeMonths.map(({ year: y, month: m }) => buildMonthData(y, m, events)),
    [threeMonths, events]
  );

  const prevMonth = () => setCurrentDate(d => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  const nextMonth = () => setCurrentDate(d => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  const goToday   = () => { setCurrentDate(new Date()); setActivePodMonth(0); };

  if (loading) return null;

  return (
    <div className="pod-screen m-screen-1">
      <PageHeader
        onMenu={() => setActiveSheet('menu')}
        onMessages={() => setActiveSheet('messages')}
        onNotifications={() => setActiveSheet('notif')}
      />

      <div style={{ padding: 'calc(env(safe-area-inset-top) + 66px) 16px 100px', display: 'flex', flexDirection: 'column', gap: 10 }}>

        {activeColl?.status === 'not_activated' && <MobileWorkspaceNotActivatedBanner />}
        {activeColl?.status === 'frozen' && <MobileWorkspaceFrozenBanner isOwner={activeColl?.role === 'owner'} />}

        {/* Page heading */}
        <button
          onClick={() => router.push(`${navPrefix}/dashboard`)}
          style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 0, padding: '0 0 4px 2px', cursor: 'pointer', textAlign: 'left' }}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--m-ink, #0E1116)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6"/>
          </svg>
          <h1 style={{ margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1, color: 'var(--m-ink, #0E1116)' }}>
            {t('pageTitle')}
          </h1>
        </button>

        {/* View toggle + new appointment */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ flex: 1, display: 'flex', gap: 6, background: 'rgba(14,17,22,0.08)', padding: '4px', borderRadius: 24 }}>
            {[
              { key: 'grid',     label: t('month') },
              { key: 'timeline', label: t('timeline') },
            ].map(({ key, label }) => {
              const on = view === key;
              return (
                <button key={key} onClick={() => setView(key)}
                  style={{ flex: 1, height: 40, border: 0, borderRadius: 20, fontSize: 14, fontWeight: 700, cursor: 'pointer', background: on ? '#fff' : 'transparent', color: on ? 'var(--m-ink)' : 'var(--m-ink-2)', boxShadow: on ? '0 1px 4px rgba(0,0,0,0.12)' : 'none' }}>
                  {label}
                </button>
              );
            })}
          </div>
          <button
            onClick={() => setNewApptOpen(true)}
            aria-label={t('newAppointment')}
            style={{ flexShrink: 0, width: 48, height: 48, borderRadius: 24, background: monthColor(month).bg, color: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.78rem', fontWeight: 600, alignItems: 'center', padding: '0 2px' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ width: 20, height: 8, borderRadius: 3, background: 'var(--success)', display: 'inline-block' }} />
            {t('project')}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ width: 20, height: 8, borderRadius: 3, background: 'var(--warning)', display: 'inline-block' }} />
            {t('quote')}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ width: 20, height: 8, borderRadius: 3, background: 'var(--accent)', display: 'inline-block' }} />
            {t('appointment')}
          </span>
        </div>

        {/* ── TIMELINE VIEW ──────────────────────────────────────────────────── */}
        {view === 'timeline' && (
          upcomingEvents.length === 0 ? (
            <div style={{ borderRadius: 28, background: monthColor(month).deep, padding: '28px 20px', textAlign: 'center' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'rgba(255,255,255,0.6)' }}>{t('noUpcoming')}</div>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.4)', marginTop: 6 }}>{t('noUpcomingHint')}</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {upcomingEvents.map(event => {
                const isProject     = event.type === 'project';
                const isAppointment = event.type === 'appointment';
                const accentColor   = isProject ? 'var(--success)' : isAppointment ? 'var(--accent)' : 'var(--warning)';
                const Wrapper = isAppointment ? 'button' : event.href ? AppLink : 'div';
                return (
                  <Wrapper
                    key={event.id}
                    href={!isAppointment ? (event.href || undefined) : undefined}
                    onClick={isAppointment ? () => setSelectedApptId(event.apptId) : undefined}
                    style={{ textDecoration: 'none', ...(isAppointment ? { background: 'none', border: 'none', padding: 0, width: '100%', cursor: 'pointer', textAlign: 'left' } : {}) }}
                  >
                    <div style={{ background: '#fff', borderRadius: 22, padding: '14px 16px', borderLeft: `4px solid ${accentColor}`, display: 'flex', alignItems: 'flex-start', gap: '0.85rem', boxShadow: CARD_SHADOW }}>
                      <div style={{ padding: '0.45rem', borderRadius: 'var(--radius-md)', background: isProject ? 'var(--success-bg)' : isAppointment ? '#eff6ff' : 'var(--warning-bg)', flexShrink: 0 }}>
                        {isProject      ? <FolderKanban size={18} color="var(--success)" />
                        : isAppointment ? <Clock        size={18} color="var(--accent)" />
                        :                 <FileText     size={18} color="var(--warning)" />}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {event.title}{event.clientName ? <span style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--text-secondary)' }}> · {event.clientName}</span> : null}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem', display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                          <span>
                            {isAppointment && event.time
                              ? `${formatDate(event.start)} ${event.time.slice(0,5)}`
                              : `${event.start ? formatDate(event.start) : '?'}${event.end && event.end.getTime() !== event.start?.getTime() ? ` – ${formatDate(event.end)}` : ''}`}
                          </span>
                          <span style={{ fontWeight: 600, color: accentColor }}>
                            {isProject ? t('project') : isAppointment ? t('appointment') : (QUOTE_STATUSES.find(s => s.id === event.status)?.label || t('quote'))}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Wrapper>
                );
              })}
            </div>
          )
        )}

        {/* ── GRID VIEW (month pods) ─────────────────────────────────────────── */}
        {view === 'grid' && (
          <>
            {/* Month navigation */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button onClick={prevMonth} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(14,17,22,0.08)', color: 'var(--m-ink)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
              </button>
              <button onClick={goToday} style={{ flex: 1, height: 44, border: 0, borderRadius: 22, background: 'rgba(14,17,22,0.08)', color: 'var(--m-ink)', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                {t('today')}
              </button>
              <button onClick={nextMonth} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(14,17,22,0.08)', color: 'var(--m-ink)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
              </button>
            </div>

            {/* Three month pods */}
            {threeMonths.map((mn, mIdx) => {
              const { weeks, weekSlices, count } = threeMonthsData[mIdx];
              const colors = monthColor(mn.month);
              return (
                <MonthPod
                  key={`${mn.year}-${mn.month}`}
                  monthLabel={MONTHS_LOC[mn.month]}
                  year={mn.year}
                  count={count}
                  isActive={activePodMonth === mIdx}
                  onActivate={() => setActivePodMonth(mIdx)}
                  colors={colors}
                >
                  <MonthGrid
                    y={mn.year}
                    m={mn.month}
                    weeks={weeks}
                    weekSlices={weekSlices}
                    today={today}
                    AppLink={AppLink}
                    setSelectedApptId={setSelectedApptId}
                  />
                </MonthPod>
              );
            })}
          </>
        )}
      </div>

      <Dock
        onCreatePress={() => setNewApptOpen(true)}
        activePodColor={{ plusBg: monthColor(month).bg, plusFg: '#FFFFFF' }}
      />

      {/* Modals */}
      <NewAppointmentModal
        isOpen={newApptOpen}
        onClose={() => { setNewApptOpen(false); fetchAppointments(); }}
      />
      <AppointmentDetailModal
        apptId={selectedApptId}
        isOpen={!!selectedApptId}
        onClose={() => setSelectedApptId(null)}
        onChanged={fetchAppointments}
      />

      {/* Sheets */}
      {activeSheet === 'notif'    && <NotifSheet    onClose={() => setActiveSheet(null)} />}
      {activeSheet === 'messages' && <MessagesSheet onClose={() => setActiveSheet(null)} />}
      {activeSheet === 'menu'     && <MenuSheet     onClose={() => setActiveSheet(null)} />}
    </div>
  );
}
