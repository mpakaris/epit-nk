'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import NewAppointmentModal from '@/components/NewAppointmentModal';
import { toDay } from '@/lib/calendarEvents';
import { apiFetch } from '@/lib/apiFetch';

// This week: appointments of every workspace, and project and offer end dates of the open one
export default function DashboardWeek({ reloadKey }) {
  const t = useTranslations('mobilePods');
  const locale = useLocale();
  const { projects = [], quotes = [], clients = [], isDemoMode, impersonating } = useApp();
  const [appointments, setAppointments] = useState([]);
  const [adding, setAdding] = useState(false);
  const [today] = useState(() => toDay(new Date()));
  const [selected, setSelected] = useState(() => toDay(new Date()));

  const load = useCallback(() => {
    // The route answers for the signed-in user, so skip it while impersonating
    if (isDemoMode || impersonating) return;
    apiFetch('/api/appointments?all=1')
      .then(r => (r.ok ? r.json() : null))
      .then(d => d && setAppointments(d.appointments || []))
      .catch(() => {});
  }, [isDemoMode, impersonating]);
  useEffect(() => { load(); }, [load, reloadKey]);

  const prefix = isDemoMode ? '/demo' : '';
  const clientName = (id) => clients.find(c => c.id === id)?.name || '';
  const events = [
    ...projects.filter(p => p.end_date || p.deadline).map(p => ({
      day: toDay(p.end_date || p.deadline), title: p.name, meta: clientName(p.client_id), href: `${prefix}/projektek/${p.id}`,
    })),
    ...quotes.filter(q => q.end_date && q.status !== 'rejected').map(q => ({
      day: toDay(q.end_date), title: q.title, meta: clientName(q.client_id), href: `${prefix}/ajanlatok/${q.id}`,
    })),
    ...appointments.filter(a => a.date).map(a => ({
      day: toDay(a.date), title: a.title, meta: clientName(a.client_id), time: a.time?.slice(0, 5),
    })),
  ];
  const on = (day) => events.filter(e => e.day.getTime() === day.getTime());

  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });

  return (
    <section className="dk-wk" aria-label={t('weekCalendar')}>
      <div className="dk-wk-head">
        <b>{t('thisWeek')}</b>
        <button type="button" className="dk-pc-menu" onClick={() => setAdding(true)} aria-label={t('createAppointment')}>
          <Plus size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="dk-wk-days">
        {days.map(day => {
          const look = ['dk-wk-day', day.getTime() === today.getTime() && 'dk-wk-today', on(day).length && 'dk-wk-has'].filter(Boolean).join(' ');
          return (
            <button key={day.getTime()} type="button" className={look} aria-pressed={day.getTime() === selected.getTime()}
              onClick={() => setSelected(day)} aria-label={day.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}>
              <span>{day.toLocaleDateString(locale, { weekday: 'short' })}</span>
              <span className="dk-wk-num">{day.getDate()}</span>
              <span className="dk-wk-mark" />
            </button>
          );
        })}
      </div>
      {on(selected).length === 0 && <div className="dk-wk-event dk-m">{t('noEvents')}</div>}
      {on(selected).map((ev, i) => {
        const Row = ev.href ? Link : 'div';
        return (
          <Row key={i} href={ev.href} className="dk-wk-event">
            {ev.time && <b>{ev.time}</b>}
            <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <b>{ev.title}</b>
              {ev.meta && <span className="dk-m">{ev.meta}</span>}
            </span>
          </Row>
        );
      })}
      <NewAppointmentModal isOpen={adding} onClose={() => { setAdding(false); load(); }} />
    </section>
  );
}
