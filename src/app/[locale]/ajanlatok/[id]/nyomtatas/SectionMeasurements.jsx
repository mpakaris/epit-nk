'use client';

import { useTranslations } from 'next-intl';

export const WINDOW_M2 = 1.5;

export const DOOR_M2   = 2.0;

export function SectionMeasurements({ section }) {
  const t = useTranslations('offerPrint');
  const w = Number(section.width_m), l = Number(section.length_m);
  const floor     = w > 0 && l > 0 ? w * l : (section.size_m2 != null ? Number(section.size_m2) : null);
  const perimeter = w > 0 && l > 0 ? 2 * (w + l) : null;
  const h         = Number(section.height_m) || 0;
  const wins      = section.window_count || 0;
  const doors     = section.door_count   || 0;
  const openings  = wins * WINDOW_M2 + doors * DOOR_M2;
  const grossWall = perimeter && h > 0 ? perimeter * h : null;
  const netWall   = grossWall != null ? Math.max(0, grossWall - openings) : null;
  const fmtM2     = v => Number(v).toFixed(2).replace('.', ',') + ' m²';

  const chips = [
    floor     != null && `${t('measureFloor')} ${fmtM2(floor)}`,
    h > 0             && t('measureHeight', { height: h }),
    wins > 0          && t('measureWindows', { count: wins }),
    doors > 0         && t('measureDoors',   { count: doors }),
    netWall   != null && `${t('measureNetWall')} ${fmtM2(netWall)}`,
  ].filter(Boolean);

  if (!chips.length) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.3rem' }}>
      {chips.map(c => (
        <span key={c} style={{ fontSize: '0.7rem', padding: '0.1rem 0.5rem', borderRadius: 999, background: '#f1f5f9', color: '#475569', fontWeight: 600 }}>{c}</span>
      ))}
    </div>
  );
}
