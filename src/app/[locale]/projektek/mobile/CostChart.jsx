'use client';

import { formatMoney } from '@/lib/constants';
import { PROJ_BG } from './projectDetailShared';

export function CostChart({ events, target, userCurrency, t }) {
  const W = 300, H = 126;
  const PAD = { top: 18, right: 8, bottom: 34, left: 8 };
  const iW = W - PAD.left - PAD.right;
  const iH = H - PAD.top - PAD.bottom;

  if (events.length === 0) {
    return <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68', padding: '4px 0', display: 'block' }}>{t('costChartEmpty')}</span>;
  }

  const maxY = Math.max(...events.map(e => e.cumulative), target || 0) || 1;
  const toX = (i) => PAD.left + (events.length < 2 ? iW / 2 : (i / (events.length - 1)) * iW);
  const toY = (v) => PAD.top + iH - (v / maxY) * iH;

  const linePts = events.map((e, i) => `${toX(i)},${toY(e.cumulative)}`).join(' ');
  const fillD   = `M${toX(0)},${H - PAD.bottom} ${events.map((e, i) => `L${toX(i)},${toY(e.cumulative)}`).join(' ')} L${toX(events.length - 1)},${H - PAD.bottom} Z`;
  const targetY = target ? toY(target) : null;
  const last    = events[events.length - 1];
  const pct     = target ? Math.round((last.cumulative / target) * 100) : null;
  const over    = target && last.cumulative > target;

  // Date labels: up to 4 evenly distributed, deduped by month
  const fmtLabel = (dateStr) => {
    const d = new Date(dateStr + 'T12:00:00');
    return d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
  };
  const allSpanYears = (() => {
    const y0 = new Date(events[0].date + 'T12:00:00').getFullYear();
    const y1 = new Date(last.date + 'T12:00:00').getFullYear();
    return y0 !== y1;
  })();
  const labelCount = Math.min(4, events.length);
  const rawIndices = labelCount <= 1
    ? [0]
    : Array.from({ length: labelCount }, (_, k) => Math.round(k * (events.length - 1) / (labelCount - 1)));
  // Deduplicate by month string so we never print the same month twice
  const seen = new Set();
  const labelIndices = rawIndices.filter(i => {
    const key = events[i].date.slice(0, 7);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const baseline = H - PAD.bottom;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: H, overflow: 'visible' }}>
        {/* Baseline rule */}
        <line x1={PAD.left} y1={baseline} x2={W - PAD.right} y2={baseline}
          stroke="#D5D2C8" strokeWidth="1" />
        <path d={fillD} fill={over ? 'rgba(183,28,28,0.08)' : 'rgba(38,50,72,0.07)'} />
        <polyline points={linePts} fill="none" stroke={over ? '#B71C1C' : PROJ_BG} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {targetY != null && (
          <line x1={PAD.left} y1={targetY} x2={W - PAD.right} y2={targetY}
            stroke="#E06000" strokeWidth="1.5" strokeDasharray="5 3" />
        )}
        {events.map((e, i) => (
          <circle key={i} cx={toX(i)} cy={toY(e.cumulative)} r={i === events.length - 1 ? 4 : 2.5}
            fill={over ? '#B71C1C' : PROJ_BG} />
        ))}
        {/* Date labels */}
        {labelIndices.map(i => (
          <text
            key={i}
            x={toX(i)}
            y={baseline + 14}
            textAnchor={i === 0 ? 'start' : i === events.length - 1 ? 'end' : 'middle'}
            fontSize="9.5"
            fill="#8A8F97"
            fontFamily="var(--font-main, system-ui)"
            fontWeight="600"
          >
            {fmtLabel(events[i].date)}
          </text>
        ))}
      </svg>
      <div style={{ display: 'flex', gap: 8 }}>
        <div style={{ flex: 1, background: over ? '#FDECEC' : '#E3E7EE', borderRadius: 14, padding: '8px 12px' }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: over ? '#9B1C1C' : '#5A5F68', display: 'block' }}>{t('costChartSpent')}</span>
          <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.02em', fontSize: 18, color: over ? '#B71C1C' : PROJ_BG }}>{formatMoney(last.cumulative, userCurrency)}</b>
        </div>
        {target && (
          <div style={{ flex: 1, background: '#FFF1E0', borderRadius: 14, padding: '8px 12px' }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#8A4200', display: 'block' }}>{t('costChartTarget')}</span>
            <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.02em', fontSize: 18, color: '#E06000' }}>{pct}%</b>
          </div>
        )}
      </div>
    </div>
  );
}
