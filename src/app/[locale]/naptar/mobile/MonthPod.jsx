'use client';

import { useLocale } from 'next-intl';
import { formatDate } from '@/lib/constants';
import { Clock, FolderKanban, FileText } from 'lucide-react';
import { EVENT_H, DAY_NUM_H } from '@/lib/calendarEvents';

// ─── Per-month color palette (12 entries, one per calendar month) ────────────
export const MONTH_PALETTE = [
  { bg: '#2F5BFF', deep: '#0E1840', soft: 'rgba(255,255,255,0.75)', glass: 'rgba(255,255,255,0.17)', glow: 'rgba(255,255,255,0.10)' }, // Jan — cobalt
  { bg: '#0A7F72', deep: '#063028', soft: 'rgba(255,255,255,0.75)', glass: 'rgba(255,255,255,0.15)', glow: 'rgba(255,255,255,0.08)' }, // Feb — teal
  { bg: '#7C3AED', deep: '#1C1038', soft: 'rgba(255,255,255,0.78)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.09)' }, // Mar — violet
  { bg: '#E11D48', deep: '#3B0618', soft: 'rgba(255,255,255,0.78)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.09)' }, // Apr — rose
  { bg: '#B45309', deep: '#2C1206', soft: 'rgba(255,255,255,0.75)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.08)' }, // May — amber
  { bg: '#0369A1', deep: '#082032', soft: 'rgba(255,255,255,0.75)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.08)' }, // Jun — sky
  { bg: '#D97706', deep: '#271500', soft: 'rgba(255,255,255,0.72)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.08)' }, // Jul — orange
  { bg: '#BE185D', deep: '#3B0A24', soft: 'rgba(255,255,255,0.78)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.09)' }, // Aug — pink
  { bg: '#1D6A42', deep: '#082516', soft: 'rgba(255,255,255,0.75)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.08)' }, // Sep — green
  { bg: '#7C2D12', deep: '#2C0A04', soft: 'rgba(255,255,255,0.75)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.08)' }, // Oct — burnt orange
  { bg: '#1E3A5F', deep: '#0B1829', soft: 'rgba(255,255,255,0.72)', glass: 'rgba(255,255,255,0.13)', glow: 'rgba(255,255,255,0.07)' }, // Nov — navy
  { bg: '#4C1D95', deep: '#16093A', soft: 'rgba(255,255,255,0.78)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.09)' }, // Dec — deep violet
];

export function monthColor(monthIndex) {
  return MONTH_PALETTE[((monthIndex % 12) + 12) % 12];
}

// ─── Month grid (rendered inside the dark pod body) ──────────────────────────
export function MonthGrid({ y, m, weekSlices, weeks, today, AppLink, setSelectedApptId }) {
  const weekday = new Intl.DateTimeFormat(useLocale(), { weekday: 'short' });
  // 1 January 2024 was a Monday
  const weekdays = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(2024, 0, 1 + i)));
  return (
    <>
      {/* Day-of-week headers */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', marginBottom: 2 }}>
        {weekdays.map((d, i) => (
          <div key={i} style={{
            textAlign: 'center', fontSize: '0.68rem', fontWeight: 700,
            color: i >= 5 ? '#FF8A8A' : 'rgba(255,255,255,0.55)',
            padding: '0.25rem 0', letterSpacing: '0.05em', textTransform: 'uppercase',
          }}>
            {d}
          </div>
        ))}
      </div>

      {/* Week rows */}
      <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', background: 'rgba(255,255,255,0.06)' }}>
        {weeks.map((week, wIdx) => {
          const lanes = weekSlices[wIdx] || [];
          const rowH = DAY_NUM_H + Math.max(1, lanes.length) * EVENT_H + 6;

          return (
            <div key={wIdx} style={{ position: 'relative', height: rowH, borderTop: wIdx > 0 ? '1px solid rgba(255,255,255,0.08)' : 'none', minHeight: rowH }}>
              {/* Day-number cells */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', height: DAY_NUM_H }}>
                {week.map(({ date, inMonth }, dIdx) => {
                  const isToday  = date.getTime() === today.getTime();
                  const isWeekend = dIdx >= 5;
                  return (
                    <div key={dIdx} style={{
                      borderLeft: dIdx > 0 ? '1px solid rgba(255,255,255,0.08)' : 'none',
                      padding: '5px 7px 3px',
                      display: 'flex', justifyContent: 'flex-end',
                    }}>
                      {isToday ? (
                        <span style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--accent)', color: '#fff', fontSize: '0.75rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                          {date.getDate()}
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.75rem', fontWeight: inMonth ? 600 : 400, color: inMonth ? (isWeekend ? '#FF8A8A' : 'rgba(255,255,255,0.90)') : 'rgba(255,255,255,0.28)' }}>
                          {date.getDate()}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Event bars */}
              <div style={{ position: 'absolute', top: DAY_NUM_H, left: 0, right: 0, bottom: 0 }}>
                {lanes.map((lane, laneIdx) =>
                  lane.map(({ ev, colStart, colEnd, startsHere, endsHere }) => {
                    const isProject     = ev.type === 'project';
                    const isAppointment = ev.type === 'appointment';
                    const GridEl = isAppointment ? 'button' : AppLink;
                    const baseColor = isProject ? 'var(--success)' : isAppointment ? 'var(--accent)' : 'var(--warning)';
                    const bgColor   = isProject ? 'var(--success-bg)' : isAppointment ? '#eff6ff' : 'var(--warning-bg)';
                    const textColor = isProject ? 'var(--success-text)' : isAppointment ? '#1d4ed8' : 'var(--warning-text)';
                    const span = colEnd - colStart + 1;
                    const leftPct  = (colStart / 7) * 100;
                    const widthPct = (span / 7) * 100;

                    return (
                      <GridEl
                        key={`${ev.id}-${laneIdx}`}
                        href={!isAppointment ? ev.href : undefined}
                        onClick={isAppointment ? () => setSelectedApptId(ev.apptId) : undefined}
                        title={[ev.title, ev.clientName, `${ev.start ? formatDate(ev.start) : '?'} – ${ev.end ? formatDate(ev.end) : '?'}`].filter(Boolean).join(' · ')}
                        style={{
                          position: 'absolute',
                          top: laneIdx * EVENT_H + 2,
                          left:  `calc(${leftPct}%  + ${startsHere ? 3 : 0}px)`,
                          width: `calc(${widthPct}% - ${(startsHere ? 3 : 0) + (endsHere ? 3 : 0)}px)`,
                          height: EVENT_H - 4,
                          background: bgColor,
                          borderTop:    `1.5px solid ${baseColor}`,
                          borderBottom: `1.5px solid ${baseColor}`,
                          borderLeft:  startsHere ? `3px solid ${baseColor}` : 'none',
                          borderRight: endsHere   ? `2px solid ${baseColor}` : 'none',
                          borderRadius: `${startsHere ? 4 : 0}px ${endsHere ? 4 : 0}px ${endsHere ? 4 : 0}px ${startsHere ? 4 : 0}px`,
                          color: textColor,
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          paddingLeft: startsHere ? '6px' : '3px',
                          paddingRight: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          overflow: 'hidden',
                          textDecoration: 'none',
                          whiteSpace: 'nowrap',
                          textOverflow: 'ellipsis',
                          cursor: 'pointer',
                          zIndex: 1,
                          border: 'none',
                        }}
                      >
                        {startsHere && (
                          <span style={{ display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
                            {isProject      ? <FolderKanban size={10} style={{ marginRight: 3, flexShrink: 0 }} />
                            : isAppointment ? <Clock        size={10} style={{ marginRight: 3, flexShrink: 0 }} />
                            :                 <FileText     size={10} style={{ marginRight: 3, flexShrink: 0 }} />}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {ev.time ? `${ev.time.slice(0,5)} ` : ''}{ev.title}{ev.clientName ? ` · ${ev.clientName}` : ''}
                            </span>
                          </span>
                        )}
                      </GridEl>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ─── Month pod ────────────────────────────────────────────────────────────────
export function MonthPod({ monthLabel, year, count, isActive, onActivate, colors, children }) {
  const { bg, deep, soft, glass, glow } = colors;
  return (
    <section style={{ flexShrink: 0, borderRadius: 28, overflow: 'hidden', background: deep, boxShadow: '0 24px 40px -24px rgba(14,17,22,0.5)' }}>
      {/* Strip */}
      <div style={{ position: 'relative', height: 64, overflow: 'hidden', background: bg, color: '#fff' }}>
        {/* Glow orb */}
        <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -130, width: 280, height: 280, borderRadius: 140, background: glow, pointerEvents: 'none' }} />

        <button
          onClick={() => !isActive && onActivate()}
          aria-pressed={isActive}
          style={{
            position: 'relative', width: '100%', height: 64,
            boxSizing: 'border-box', padding: '0 16px 0 14px',
            border: 0, background: 'transparent', color: 'inherit',
            display: 'flex', alignItems: 'center', gap: 12,
            textAlign: 'left', cursor: isActive ? 'default' : 'pointer',
          }}
        >
          {/* Calendar icon */}
          <span style={{ flexShrink: 0, width: 42, height: 42, borderRadius: 21, background: glass, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>
            </svg>
          </span>

          {/* Month + year */}
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {monthLabel}
            </span>
            <span style={{ fontSize: 13, fontWeight: 500, color: soft }}>{year}</span>
          </span>

          {/* Event count badge */}
          <span style={{ flexShrink: 0, minWidth: 32, height: 26, padding: '0 10px', boxSizing: 'border-box', borderRadius: 13, background: '#fff', color: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}>
            {count == null ? '—' : count}
          </span>
        </button>
      </div>

      {/* Expanded body */}
      {isActive && (
        <div style={{ boxSizing: 'border-box', padding: '16px 14px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {children}
        </div>
      )}
    </section>
  );
}

export { CARD_SHADOW } from '@/lib/mobileShadow';
