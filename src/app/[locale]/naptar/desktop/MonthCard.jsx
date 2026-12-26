'use client';

import { formatDate } from '@/lib/constants';
import { FolderKanban, FileText, Clock } from 'lucide-react';
import { EVENT_H, DAY_NUM_H } from '@/lib/calendarEvents';

export function MonthCard({ monthLabel, year, weeks, weekSlices, today, AppLink, setSelectedApptId, DAYS_LOC }) {
  return (
    <section className="dk-card" style={{ overflow: 'hidden' }}>
      {/* Month heading */}
      <div style={{ padding: '16px 20px 12px', borderBottom: '1px solid #EDEBE5' }}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 17, fontWeight: 700, letterSpacing: '-0.01em', color: 'var(--text-primary)' }}>
          {monthLabel} <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>{year}</span>
        </span>
      </div>

      {/* Day-of-week headers */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderBottom: '1px solid #EDEBE5', background: '#FAFAFA' }}>
        {DAYS_LOC.map((d, i) => (
          <div key={i} style={{
            textAlign: 'center', fontSize: '0.7rem', fontWeight: 700,
            color: i >= 5 ? 'var(--danger-text)' : 'var(--text-muted)',
            padding: '6px 0', letterSpacing: '0.05em', textTransform: 'uppercase',
          }}>
            {d}
          </div>
        ))}
      </div>

      {/* Week rows */}
      <div>
        {weeks.map((week, wIdx) => {
          const lanes = weekSlices[wIdx] || [];
          const rowH = DAY_NUM_H + Math.max(1, lanes.length) * EVENT_H + 6;

          return (
            <div key={wIdx} style={{ position: 'relative', height: rowH, minHeight: rowH, borderTop: wIdx > 0 ? '1px solid #EDEBE5' : 'none' }}>
              {/* Day-number cells */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', height: DAY_NUM_H }}>
                {week.map(({ date, inMonth }, dIdx) => {
                  const isToday   = date.getTime() === today.getTime();
                  const isWeekend = dIdx >= 5;
                  return (
                    <div key={dIdx} style={{
                      borderLeft: dIdx > 0 ? '1px solid #EDEBE5' : 'none',
                      padding: '5px 7px 3px',
                      background: !inMonth ? '#F8F8F9' : isWeekend ? '#FAFAFA' : '#fff',
                      display: 'flex', justifyContent: 'flex-end',
                    }}>
                      {isToday ? (
                        <span style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--accent)', color: '#fff', fontSize: '0.73rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                          {date.getDate()}
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.73rem', fontWeight: inMonth ? 600 : 400, color: inMonth ? (isWeekend ? 'var(--danger-text)' : 'var(--text-primary)') : 'var(--text-muted)' }}>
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
                          left:  `calc(${leftPct}% + ${startsHere ? 3 : 0}px)`,
                          width: `calc(${widthPct}% - ${(startsHere ? 3 : 0) + (endsHere ? 3 : 0)}px)`,
                          height: EVENT_H - 4,
                          background: bgColor,
                          borderTop:    `1.5px solid ${baseColor}`,
                          borderBottom: `1.5px solid ${baseColor}`,
                          borderLeft:  startsHere ? `3px solid ${baseColor}` : 'none',
                          borderRight: endsHere   ? `2px solid ${baseColor}` : 'none',
                          borderRadius: `${startsHere ? 4 : 0}px ${endsHere ? 4 : 0}px ${endsHere ? 4 : 0}px ${startsHere ? 4 : 0}px`,
                          color: textColor,
                          fontSize: '0.68rem',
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
                          border: isAppointment ? 'none' : undefined,
                        }}
                      >
                        {startsHere && (
                          <span style={{ display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
                            {isProject      ? <FolderKanban size={10} style={{ marginRight: 3, flexShrink: 0 }} />
                            : isAppointment ? <Clock        size={10} style={{ marginRight: 3, flexShrink: 0 }} />
                            :                 <FileText     size={10} style={{ marginRight: 3, flexShrink: 0 }} />}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {ev.time ? `${ev.time.slice(0, 5)} ` : ''}{ev.title}{ev.clientName ? ` · ${ev.clientName}` : ''}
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
    </section>
  );
}
