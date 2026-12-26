export const BRAND = '#0f172a';

export const ACCENT = '#2563eb';

export const FONT = "'Plus Jakarta Sans', system-ui, sans-serif";

export function fmtMoney(n) { return Number(n || 0).toLocaleString('hu-HU') + ' Ft'; }

export function fmtDate(d, locale) {
  if (!d) return null;
  const loc = locale === 'de' ? 'de-DE' : locale === 'en' ? 'en-GB' : 'hu-HU';
  return new Date(d).toLocaleDateString(loc, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function DocTypeBadge({ type, i }) {
  const cfg = type === 'offer'
    ? { label: i.typeOffer, bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' }
    : { label: i.typeProject, bg: '#f5f3ff', color: '#7c3aed', border: '#ddd6fe' };
  return (
    <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.15rem 0.55rem', borderRadius: 99, background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}`, letterSpacing: '0.02em', flexShrink: 0 }}>
      {cfg.label}
    </span>
  );
}
