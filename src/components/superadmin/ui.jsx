'use client';

// Building blocks of the superadmin console. English only; one responsive layout (function over design).
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { fetchJson } from '@/lib/api';

/** { data, error, reload }. A failed load is never shown as an empty list. */
export function useLoad(url) {
  // Kept with its url, so the answer for one address is never shown under another
  const [state, setState] = useState({ url, data: null, error: null });
  const reload = useCallback(() => fetchJson(url)
    .then(data => setState({ url, data, error: null }))
    .catch(err => setState(s => ({ url, data: s.url === url ? s.data : null, error: err.message || 'Could not load.' }))), [url]);
  useEffect(() => { reload(); }, [reload]);
  const current = state.url === url;
  return { data: current ? state.data : null, error: current ? state.error : null, reload };
}

export const money = (micro) => `$${((micro || 0) / 1_000_000).toFixed(2)}`;
export const date = (value) => (value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
export const dateTime = (value) => (value ? new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');

export function ago(value) {
  if (!value) return 'never';
  const min = Math.round((Date.now() - new Date(value)) / 60_000);
  if (min < 60) return `${Math.max(min, 0)} min ago`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h ago`;
  return `${Math.round(min / 1440)} days ago`;
}

export function Page({ title, sub, back, actions, children }) {
  return (
    <div className="sa-page">
      {back && <Link href={back.href} className="sa-back">‹ {back.label}</Link>}
      <header className="sa-head">
        <div>
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {actions && <div className="sa-actions">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Loading({ error, retry }) {
  if (!error) return <p className="sa-muted">Loading…</p>;
  return (
    <div className="sa-alert">
      <span>{error}</span>
      {retry && <button type="button" className="sa-btn" onClick={retry}>Retry</button>}
    </div>
  );
}

export function Section({ title, empty, children }) {
  const rows = [children].flat().filter(Boolean);
  return (
    <section className="sa-section">
      {title && <h2>{title}</h2>}
      <div className="sa-card">{rows.length ? rows : <p className="sa-muted sa-empty">{empty || 'Nothing here.'}</p>}</div>
    </section>
  );
}

export function Row({ title, sub, right, tone, href, onClick, active }) {
  const body = (
    <>
      {tone && <span className={`sa-dot sa-dot-${tone}`} />}
      <span className="sa-row-main">
        <span className="sa-row-title">{title}</span>
        {sub && <span className="sa-row-sub">{sub}</span>}
      </span>
      {right !== undefined && <span className="sa-row-right">{right}</span>}
    </>
  );
  const className = `sa-row${active ? ' sa-row-active' : ''}`;
  if (href) return <Link href={href} className={className}>{body}</Link>;
  if (onClick) return <button type="button" className={className} onClick={onClick}>{body}</button>;
  return <div className={className}>{body}</div>;
}

export function Stats({ items }) {
  return (
    <div className="sa-stats">
      {items.map(([value, label]) => (
        <div key={label} className="sa-card sa-stat"><b>{value}</b><span>{label}</span></div>
      ))}
    </div>
  );
}

export function Chips({ options, value, onChange }) {
  return (
    <div className="sa-chips">
      {options.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{label}</button>
      ))}
    </div>
  );
}
