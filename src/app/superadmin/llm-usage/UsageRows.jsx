'use client';

import { useState } from 'react';
import { fmtTs, fmtCost, fmtTokens, fmtNum, PROVIDER_COLOR, SOURCE_COLOR } from './usageFormat';
import { Badge } from './UsageParts';

export function UserSummary({ byUser, activeUserId, onSelect }) {
  if (!byUser || byUser.length === 0) return null;
  const maxCost = byUser[0]?.cost || 1;
  return (
    <div className="card" style={{ marginBottom: '1.25rem', padding: '1rem' }}>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
        Cost by user — click to filter
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        {byUser.map(u => {
          const isActive = u.user_id === activeUserId;
          const name = u.display_name || u.email || u.user_id?.slice(0, 8) || 'Unknown';
          const pct  = Math.max(2, (u.cost / maxCost) * 100);
          return (
            <button
              key={u.user_id || 'anon'}
              type="button"
              onClick={() => onSelect(isActive ? '' : u.user_id)}
              style={{ display: 'grid', gridTemplateColumns: '180px 1fr 90px 70px 70px', alignItems: 'center', gap: '0.75rem', padding: '0.5rem 0.75rem', border: 0, borderRadius: 'var(--radius-md)', background: isActive ? 'var(--accent-light)' : 'var(--bg-subtle)', cursor: 'pointer', textAlign: 'left', transition: 'background 0.1s' }}
              onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'var(--border-subtle)'; }}
              onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'var(--bg-subtle)'; }}
            >
              <span style={{ fontSize: '0.825rem', fontWeight: 600, color: isActive ? 'var(--accent)' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {name}
              </span>
              <div style={{ background: 'var(--border-subtle)', borderRadius: 4, height: 8, overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: isActive ? 'var(--accent)' : '#7c3aed', borderRadius: 4, transition: 'width 0.3s' }} />
              </div>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: isActive ? 'var(--accent)' : 'var(--text-primary)', textAlign: 'right' }}>
                {fmtCost(u.cost)}
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'right' }}>
                {fmtNum(u.calls)} calls
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'right' }}>
                {fmtNum(u.tokens)} tok
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const TH_STYLE = { padding: '0.6rem 0.85rem', textAlign: 'left', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', whiteSpace: 'nowrap' };

export function UsageRow({ row, onDetail, indent }) {
  return (
    <tr
      onClick={() => onDetail(row)}
      style={{ borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer', transition: 'background 0.1s', background: indent ? 'var(--bg-subtle)' : '' }}
      onMouseEnter={e => e.currentTarget.style.background = indent ? '#f0eef8' : 'var(--bg-subtle)'}
      onMouseLeave={e => e.currentTarget.style.background = indent ? 'var(--bg-subtle)' : ''}
    >
      <td style={{ padding: '0.5rem 0.85rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontFamily: 'monospace', fontSize: '0.75rem', paddingLeft: indent ? '2.2rem' : '0.85rem' }}>
        {fmtTs(row.created_at)}
      </td>
      <td style={{ padding: '0.5rem 0.85rem', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
        {indent ? '↳' : ''}{row.profile?.display_name || row.profile?.email || row.user_id?.slice(0, 8) || '–'}
      </td>
      <td style={{ padding: '0.5rem 0.85rem' }}>
        <Badge label={row.source || 'whatsapp'} colors={SOURCE_COLOR[row.source] || SOURCE_COLOR.web} />
      </td>
      <td style={{ padding: '0.5rem 0.85rem', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-primary)' }}>
        {row.call_type}
      </td>
      <td style={{ padding: '0.5rem 0.85rem' }}>
        <Badge label={row.provider} colors={PROVIDER_COLOR[row.provider] || PROVIDER_COLOR.openai} />
        <span style={{ marginLeft: '0.4rem', fontSize: '0.75rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>{row.model}</span>
      </td>
      <td style={{ padding: '0.5rem 0.85rem', fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
        {row.tokens_in || row.tokens_out
          ? <>{fmtTokens(row.tokens_in)} <span style={{ color: 'var(--text-muted)' }}>/</span> {fmtTokens(row.tokens_out)}</>
          : row.audio_seconds ? <span style={{ color: '#E65100' }}>{Number(row.audio_seconds).toFixed(1)}s</span>
          : '–'}
      </td>
      <td style={{ padding: '0.5rem 0.85rem', fontFamily: 'monospace', fontSize: '0.75rem', fontWeight: 600, color: row.cost_usd_micro > 10000 ? 'var(--danger-text)' : 'var(--text-primary)' }}>
        {fmtCost(row.cost_usd_micro)}
      </td>
      <td style={{ padding: '0.5rem 0.85rem', fontSize: '0.72rem', fontFamily: 'monospace', lineHeight: 1.4 }}>
        {row.entity_type
          ? <><span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{row.entity_type}</span>
              {row.entity_id && <><br /><span style={{ color: 'var(--text-muted)' }}>{row.entity_id.slice(0, 8)}…</span></>}</>
          : <span style={{ color: 'var(--text-muted)' }}>–</span>}
      </td>
    </tr>
  );
}

export function BundleRow({ bundle, onDetail }) {
  const [open, setOpen] = useState(false);
  const totalCost   = bundle.reduce((s, r) => s + (r.cost_usd_micro || 0), 0);
  const totalTokens = bundle.reduce((s, r) => s + (r.tokens_total || 0), 0);
  // The anchor call is the most expensive (usually the main o3 call)
  const anchor = bundle.reduce((best, r) => (r.cost_usd_micro || 0) > (best.cost_usd_micro || 0) ? r : best, bundle[0]);
  const user   = anchor.profile?.display_name || anchor.profile?.email || anchor.user_id?.slice(0, 8) || '–';
  const callTypes = [...new Set(bundle.map(r => r.call_type))];

  return (
    <>
      {/* Bundle header row */}
      <tr
        onClick={() => setOpen(o => !o)}
        style={{ borderBottom: open ? 'none' : '1px solid var(--border-subtle)', cursor: 'pointer', background: '#f5f3ff', transition: 'background 0.1s' }}
        onMouseEnter={e => e.currentTarget.style.background = '#ede9fe'}
        onMouseLeave={e => e.currentTarget.style.background = '#f5f3ff'}
      >
        <td style={{ padding: '0.65rem 0.85rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontFamily: 'monospace', fontSize: '0.75rem' }}>
          <span style={{ marginRight: '0.4rem', fontSize: '0.7rem', color: '#7c3aed' }}>{open ? '▼' : '▶'}</span>
          {fmtTs(anchor.created_at)}
        </td>
        <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.8rem', fontWeight: 600 }}>{user}</td>
        <td style={{ padding: '0.65rem 0.85rem' }}>
          <Badge label={anchor.source || 'web'} colors={SOURCE_COLOR[anchor.source] || SOURCE_COLOR.web} />
        </td>
        <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.75rem', color: '#7c3aed', fontWeight: 600 }}>
          {bundle.length} calls · {callTypes.slice(0, 3).join(', ')}{callTypes.length > 3 ? '…' : ''}
        </td>
        <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
          {fmtNum(totalTokens)} tokens total
        </td>
        <td style={{ padding: '0.65rem 0.85rem' }} />
        <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', fontSize: '0.825rem', fontWeight: 700, color: totalCost > 10000 ? 'var(--danger-text)' : '#7c3aed' }}>
          {fmtCost(totalCost)}
        </td>
        <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.72rem', fontFamily: 'monospace', lineHeight: 1.4 }}>
          {anchor.entity_type
            ? <><span style={{ fontWeight: 700, color: '#7c3aed' }}>{anchor.entity_type}</span>
                {anchor.entity_id && <><br /><span style={{ color: 'var(--text-muted)' }}>{anchor.entity_id.slice(0, 8)}…</span></>}</>
            : <span style={{ color: 'var(--text-muted)' }}>–</span>}
        </td>
      </tr>
      {/* Expanded child rows */}
      {open && bundle.map(row => (
        <UsageRow key={row.id} row={row} onDetail={onDetail} indent />
      ))}
      {open && <tr><td colSpan={8} style={{ borderBottom: '2px solid #7c3aed22', padding: 0 }} /></tr>}
    </>
  );
}

export function WorkflowRow({ genGroup, uploadGroups, onDetail }) {
  const [open, setOpen] = useState(false);
  const genRows     = genGroup.type === 'single' ? [genGroup.row] : genGroup.bundle;
  const uploadRows  = uploadGroups.flatMap(g => g.type === 'single' ? [g.row] : g.bundle);
  const allRows     = [...genRows, ...uploadRows];
  const totalCost   = allRows.reduce((s, r) => s + (r.cost_usd_micro || 0), 0);
  const totalTokens = allRows.reduce((s, r) => s + (r.tokens_total  || 0), 0);
  const anchor = genRows[0];
  const user   = anchor?.profile?.display_name || anchor?.profile?.email || anchor?.user_id?.slice(0, 8) || '–';

  return (
    <>
      <tr
        onClick={() => setOpen(o => !o)}
        style={{ cursor: 'pointer', background: '#fff7ed', borderBottom: open ? 'none' : '1px solid var(--border-subtle)' }}
        onMouseEnter={e => e.currentTarget.style.background = '#ffedd5'}
        onMouseLeave={e => e.currentTarget.style.background = '#fff7ed'}
      >
        <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
          <span style={{ marginRight: '0.4rem', fontSize: '0.7rem', color: '#ea580c' }}>{open ? '▼' : '▶'}</span>
          {fmtTs(anchor?.created_at)}
        </td>
        <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.8rem', fontWeight: 600 }}>{user}</td>
        <td style={{ padding: '0.65rem 0.85rem' }}>
          <Badge label={anchor?.source || 'web'} colors={SOURCE_COLOR[anchor?.source] || SOURCE_COLOR.web} />
        </td>
        <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.75rem', color: '#ea580c', fontWeight: 600 }}>
          Template Generation · {uploadGroups.length} upload batch{uploadGroups.length !== 1 ? 'es' : ''} + generate
        </td>
        <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
          {fmtNum(totalTokens)} tokens total
        </td>
        <td style={{ padding: '0.65rem 0.85rem' }} />
        <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', fontSize: '0.825rem', fontWeight: 700, color: '#ea580c' }}>
          {fmtCost(totalCost)}
        </td>
        <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.72rem', fontFamily: 'monospace', color: '#ea580c', fontWeight: 700 }}>
          workflow
        </td>
      </tr>
      {open && (
        <>
          {genGroup.type === 'single'
            ? <UsageRow row={genGroup.row} onDetail={onDetail} indent />
            : <BundleRow bundle={genGroup.bundle} onDetail={onDetail} />}
          {uploadGroups.map((g, i) =>
            g.type === 'single'
              ? <UsageRow key={g.row.id} row={g.row} onDetail={onDetail} indent />
              : <BundleRow key={g.bundle[0]?.session_id || i} bundle={g.bundle} onDetail={onDetail} />
          )}
          <tr><td colSpan={8} style={{ borderBottom: '2px solid #ea580022', padding: 0 }} /></tr>
        </>
      )}
    </>
  );
}

export function RowList({ rows, onDetail }) {
  // Step 1: group by session_id
  const groups = [];
  const sessionMap = new Map();
  for (const row of rows) {
    if (!row.session_id) {
      groups.push({ type: 'single', row });
    } else {
      if (!sessionMap.has(row.session_id)) {
        const bundle = [];
        sessionMap.set(row.session_id, bundle);
        groups.push({ type: 'bundle', bundle });
      }
      sessionMap.get(row.session_id).push(row);
    }
  }

  // Step 2: detect template generation workflows.
  // Rows are sorted descending — generate call appears before its upload sessions.
  const WINDOW_MS = 24 * 60 * 60 * 1000;
  const usedIdxs  = new Set();
  const final     = [];

  for (let i = 0; i < groups.length; i++) {
    if (usedIdxs.has(i)) continue;
    const g = groups[i];
    const anchor = g.type === 'single' ? g.row : g.bundle[0];

    if (anchor?.call_type === 'generate_templates_from_quotes') {
      const genTime = new Date(anchor.created_at).getTime();
      const relatedIdxs = [];
      for (let j = i + 1; j < groups.length; j++) {
        if (usedIdxs.has(j)) continue;
        const rg = groups[j];
        const rAnchor = rg.type === 'single' ? rg.row : rg.bundle[0];
        if (rAnchor.user_id !== anchor.user_id) continue;
        if (genTime - new Date(rAnchor.created_at).getTime() > WINDOW_MS) break;
        if (rAnchor.entity_type === 'uploaded_quote') relatedIdxs.push(j);
      }
      if (relatedIdxs.length > 0) {
        usedIdxs.add(i);
        relatedIdxs.forEach(j => usedIdxs.add(j));
        final.push({ type: 'workflow', genGroup: g, uploadGroups: relatedIdxs.map(j => groups[j]) });
        continue;
      }
    }
    final.push(g);
  }

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.825rem' }}>
      <thead>
        <tr style={{ background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-subtle)' }}>
          {['Timestamp','User','Source','Call type / Bundle','Provider · Model','Tokens in/out','Cost','Entity'].map(h => (
            <th key={h} style={TH_STYLE}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {final.map((g, i) =>
          g.type === 'workflow'
            ? <WorkflowRow key={i} genGroup={g.genGroup} uploadGroups={g.uploadGroups} onDetail={onDetail} />
            : g.type === 'single'
              ? <UsageRow key={g.row.id} row={g.row} onDetail={onDetail} />
              : <BundleRow key={g.bundle[0].session_id} bundle={g.bundle} onDetail={onDetail} />
        )}
      </tbody>
    </table>
  );
}
