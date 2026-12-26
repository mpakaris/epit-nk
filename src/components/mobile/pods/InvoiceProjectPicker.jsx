'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { matchesProject } from '@/lib/invoiceProjects';
import { LIMIT } from '@/lib/textLimits';

// Raised card with a selection circle: reads as something to tap, unlike the flat fields
const card = { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, minHeight: 72, padding: '12px 16px', borderRadius: 16, border: '1.5px solid var(--m-grab)', background: 'var(--m-card)', color: 'var(--m-ink)', boxShadow: '0 4px 10px -6px rgba(14,17,22,0.35)', textAlign: 'left', cursor: 'pointer' };

/**
 * Workspace switch (one row), search and the workspace's projects, most recently used first.
 * `workspaces` is [{ id, name, color, projects }]; `value` is the chosen project id.
 */
export default function InvoiceProjectPicker({ workspaces, workspaceId, onWorkspace, value, onChange, clientName }) {
  const t = useTranslations('invoicePages');
  const [query, setQuery] = useState('');

  const current = workspaces.find(w => w.id === workspaceId);
  const find = (w) => w.projects.filter(p => matchesProject(p, clientName(p), query));
  let results = current ? find(current).map(p => ({ p, color: current.color })) : [];
  // Nothing here: show what the other workspaces have, so a search never dead-ends
  if (query.trim() && results.length === 0) results = workspaces.flatMap(w => find(w).map(p => ({ p, from: w, color: w.color })));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 13, fontWeight: 700 }}>{t('pickProject')}</span>

      {workspaces.length > 1 && (
        <div role="tablist" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 26, background: 'var(--m-grab)', overflowX: 'auto' }}>
          {workspaces.map(w => (
            <button key={w.id} type="button" role="tab" aria-selected={w.id === workspaceId} onClick={() => onWorkspace(w.id)}
              style={{ flex: '1 0 auto', maxWidth: 200, minHeight: 44, padding: '0 14px', border: 0, borderRadius: 22, background: w.id === workspaceId ? w.color.bg : 'transparent', color: w.id === workspaceId ? w.color.fg : 'var(--m-ink)', fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer' }}>
              {w.name}
            </button>
          ))}
        </div>
      )}

      <label style={{ display: 'flex', alignItems: 'center', gap: 10, height: 52, flexShrink: 0, padding: '0 14px', borderRadius: 16, background: 'var(--m-card)', color: 'var(--m-neutral-text)' }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input maxLength={LIMIT.search} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')}
          style={{ flex: 1, minWidth: 0, height: 44, border: 0, background: 'transparent', fontSize: 16, color: 'var(--m-ink)' }} />
      </label>

      <div role="radiogroup" style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 6 }}>
        {results.map(({ p, from, color }) => {
          const on = value === p.id;
          const sub = [from?.name, clientName(p)].filter(Boolean).join(' · ');
          return (
            <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(p.id, from?.id)}
              style={{ ...card, ...(on && { borderColor: color.bg, background: color.bg, color: color.fg }) }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 15 }}>{p.name}</b>
                {sub && <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: on ? color.soft : 'var(--m-neutral-text)' }}>{sub}</span>}
              </span>
              <span aria-hidden="true" style={{ flexShrink: 0, width: 26, height: 26, borderRadius: 13, boxSizing: 'border-box', border: on ? 0 : '2px solid var(--m-grab)', background: on ? color.fg : 'transparent', color: color.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {on && <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
              </span>
            </button>
          );
        })}
        {results.length === 0 && <span style={{ fontSize: 14, fontWeight: 600 }}>{t('noProject')}</span>}
      </div>
    </div>
  );
}
