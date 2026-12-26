'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Link as LocaleLink } from '@/navigation';
import { useApp } from '@/context/AppContext';
import { formatDate, QUOTE_STATUSES } from '@/lib/constants';
import { useTranslations, useLocale } from 'next-intl';
import { ChevronLeft, ChevronRight, FolderKanban, FileText, Calendar, List, Clock } from 'lucide-react';
import NewAppointmentModal from '@/components/NewAppointmentModal';
import { WorkspaceNotActivatedBanner, WorkspaceFrozenBanner } from '@/components/desktop/WorkspaceStatusBanners';
import AppointmentDetailModal from '@/components/AppointmentDetailModal';
import { apiFetch } from '@/lib/apiFetch';
import { MonthCard } from './MonthCard';
import { buildEvents, buildMonthData } from '@/lib/calendarEvents';

// ─── Pure helpers ─────────────────────────────────────────────────────────────

// ─── Main component ───────────────────────────────────────────────────────────

export default function CalendarDesktop() {
  const { projects, quotes, clients, projectRooms, isDemoMode, contextSwitching, collectives, activeCollectiveId } = useApp();
  const activeColl = (collectives || []).find(c => c.collective_id === activeCollectiveId);
  const t = useTranslations('calendar');
  const locale = useLocale();
  const navPrefix = isDemoMode ? '/demo' : '';
  const AppLink = isDemoMode ? Link : LocaleLink;

  const DAYS_LOC = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(2024, 0, 1 + i);
    return new Intl.DateTimeFormat(locale === 'hu' ? 'hu-HU' : locale, { weekday: 'narrow' }).format(d);
  }), [locale]);

  const MONTHS_LOC = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const d = new Date(2024, i, 1);
    return new Intl.DateTimeFormat(locale === 'hu' ? 'hu-HU' : locale, { month: 'long' }).format(d);
  }), [locale]);

  const [view,           setView]           = useState('grid');
  const [currentDate,    setCurrentDate]    = useState(new Date());
  const [appointments,   setAppointments]   = useState([]);
  const [newApptOpen,    setNewApptOpen]    = useState(false);
  const [selectedApptId, setSelectedApptId] = useState(null);

  const fetchAppointments = useCallback(() => {
    apiFetch('/api/appointments')
      .then(r => r.ok ? r.json() : { appointments: [] })
      .then(d => setAppointments(d.appointments || []))
      .catch(() => {});
  }, []);
  useEffect(() => { fetchAppointments(); }, [fetchAppointments]);

  const today  = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);
  const events = useMemo(() => buildEvents(projects, quotes, clients, projectRooms, appointments, navPrefix), [projects, quotes, clients, projectRooms, appointments, navPrefix]);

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

  const upcomingEvents = useMemo(() =>
    events
      .filter(e => { const end = e.end || e.start; return end && end >= today; })
      .sort((a, b) => (a.start || a.end) - (b.start || b.end)),
    [events, today]
  );

  const prevMonth = () => setCurrentDate(d => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  const nextMonth = () => setCurrentDate(d => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  const goToday   = () => setCurrentDate(new Date());

  return (
    <div className="dk-page dk-mod-calendar">
      {/* ── Header ── */}
      <header className="dk-mh">
        <span className="dk-gl" aria-hidden="true" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <span className="dk-kick">{t('desktopKicker')}</span>
          <h1 className="dk-h1">{t('pageTitle')}</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          {/* View toggle */}
          <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,0.12)', padding: 4, borderRadius: 24 }}>
            <button
              type="button"
              onClick={() => setView('grid')}
              style={{
                height: 36, padding: '0 16px', border: 0, borderRadius: 18,
                fontSize: 13, fontWeight: 700, cursor: 'pointer',
                background: view === 'grid' ? '#fff' : 'transparent',
                color: view === 'grid' ? 'var(--text-primary)' : 'rgba(255,255,255,0.75)',
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              <Calendar size={14} />
              {t('month')}
            </button>
            <button
              type="button"
              onClick={() => setView('timeline')}
              style={{
                height: 36, padding: '0 16px', border: 0, borderRadius: 18,
                fontSize: 13, fontWeight: 700, cursor: 'pointer',
                background: view === 'timeline' ? '#fff' : 'transparent',
                color: view === 'timeline' ? 'var(--text-primary)' : 'rgba(255,255,255,0.75)',
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              <List size={14} />
              {t('timeline')}
            </button>
          </div>
          {/* New appointment */}
          <button
            type="button"
            onClick={() => setNewApptOpen(true)}
            className="dk-btn dk-btn-w"
            style={{ display: 'flex', alignItems: 'center', gap: 8 }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            {t('newAppointment')}
          </button>
        </div>
      </header>

      {/* ── Body ── */}
      <div className="dk-body">
        {contextSwitching ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="dk-ws-spinner" />
          </div>
        ) : activeColl?.status === 'not_activated' ? (
          <WorkspaceNotActivatedBanner />
        ) : (
          <>
            {activeColl?.status === 'frozen' && <WorkspaceFrozenBanner isOwner={activeColl?.role === 'owner'} />}
            {/* Legend + month navigation row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
              {/* Legend */}
              <div style={{ display: 'flex', gap: 16, alignItems: 'center', flex: 1, minWidth: 0, flexWrap: 'wrap' }}>
                {[
                  { color: 'var(--success)', label: t('project') },
                  { color: 'var(--warning)', label: t('quote') },
                  { color: 'var(--accent)',  label: t('appointment') },
                ].map(({ color, label }) => (
                  <span key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.65)' }}>
                    <span style={{ width: 20, height: 8, borderRadius: 3, background: color, display: 'inline-block' }} />
                    {label}
                  </span>
                ))}
              </div>

              {/* Month navigation (grid view only) */}
              {view === 'grid' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <button type="button" onClick={prevMonth} className="dk-btn dk-btn-g" style={{ width: 44, height: 44, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <ChevronLeft size={18} />
                  </button>
                  <button type="button" onClick={goToday} className="dk-btn dk-btn-g" style={{ padding: '0 20px', fontSize: 13 }}>
                    {t('today')}
                  </button>
                  <button type="button" onClick={nextMonth} className="dk-btn dk-btn-g" style={{ width: 44, height: 44, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <ChevronRight size={18} />
                  </button>
                </div>
              )}
            </div>

            {/* ── GRID VIEW ── */}
            {view === 'grid' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {threeMonths.map((mn, mIdx) => {
                  const { weeks, weekSlices } = threeMonthsData[mIdx];
                  return (
                    <MonthCard
                      key={`${mn.year}-${mn.month}`}
                      monthLabel={MONTHS_LOC[mn.month]}
                      year={mn.year}
                      weeks={weeks}
                      weekSlices={weekSlices}
                      today={today}
                      AppLink={AppLink}
                      setSelectedApptId={setSelectedApptId}
                      DAYS_LOC={DAYS_LOC}
                    />
                  );
                })}
              </div>
            )}

            {/* ── TIMELINE VIEW ── */}
            {view === 'timeline' && (
              upcomingEvents.length === 0 ? (
                <div className="dk-card" style={{ padding: '48px 32px', textAlign: 'center' }}>
                  <Calendar size={40} style={{ margin: '0 auto 12px', color: 'var(--text-muted)' }} />
                  <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                    {t('noUpcoming')}
                  </div>
                  <div style={{ fontSize: 14, color: 'var(--text-secondary)', fontWeight: 500 }}>
                    {t('noUpcomingHint')}
                  </div>
                </div>
              ) : (
                <div className="dk-card" style={{ overflow: 'hidden' }}>
                  {upcomingEvents.map((event, idx) => {
                    const isProject     = event.type === 'project';
                    const isAppointment = event.type === 'appointment';
                    const accentColor   = isProject ? 'var(--success)' : isAppointment ? 'var(--accent)' : 'var(--warning)';
                    const bgColor       = isProject ? 'var(--success-bg)' : isAppointment ? '#eff6ff' : 'var(--warning-bg)';
                    const Wrapper = isAppointment ? 'button' : event.href ? AppLink : 'div';
                    return (
                      <Wrapper
                        key={event.id}
                        href={!isAppointment ? (event.href || undefined) : undefined}
                        onClick={isAppointment ? () => setSelectedApptId(event.apptId) : undefined}
                        className="dk-sr"
                        style={{
                          display: 'flex', alignItems: 'center', gap: 14,
                          padding: '14px 20px',
                          borderTop: idx > 0 ? '1px solid #EDEBE5' : 'none',
                          textDecoration: 'none',
                          background: 'transparent',
                          width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer',
                          borderLeft: `4px solid ${accentColor}`,
                        }}
                      >
                        {/* Icon */}
                        <div style={{ width: 40, height: 40, borderRadius: 13, background: bgColor, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          {isProject      ? <FolderKanban size={18} color="var(--success)" />
                          : isAppointment ? <Clock        size={18} color="var(--accent)" />
                          :                 <FileText     size={18} color="var(--warning)" />}
                        </div>
                        {/* Text */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {event.title}
                            {event.clientName && <span style={{ fontWeight: 500, fontSize: 13, color: 'var(--text-secondary)' }}> &middot; {event.clientName}</span>}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600, marginTop: 2, display: 'flex', gap: 10, alignItems: 'center' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Calendar size={11} />
                              {isAppointment && event.time
                                ? `${formatDate(event.start)} ${event.time.slice(0, 5)}`
                                : `${event.start ? formatDate(event.start) : '?'}${event.end && event.end.getTime() !== event.start?.getTime() ? ` – ${formatDate(event.end)}` : ''}`}
                            </span>
                            <span style={{ color: accentColor }}>
                              {isProject ? t('project') : isAppointment ? t('appointment') : (QUOTE_STATUSES.find(s => s.id === event.status)?.label || t('quote'))}
                            </span>
                          </div>
                        </div>
                      </Wrapper>
                    );
                  })}
                </div>
              )
            )}
          </>
        )}
      </div>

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
    </div>
  );
}
