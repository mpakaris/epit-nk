'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import Modal from '@/components/Modal';
import { ArrowLeft, Cpu, RefreshCw } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

const PAGE_SIZE = 50;

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtTs(ts) {
  if (!ts) return '–';
  return new Date(ts).toLocaleString('en-GB', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function fmtCost(micro) {
  if (!micro) return '$0.000';
  const usd = micro / 1_000_000;
  if (usd < 0.001) return '< $0.001';
  return `$${usd.toFixed(4)}`;
}

function fmtTokens(n) {
  if (!n) return '–';
  return n.toLocaleString('en');
}

function fmtNum(n) {
  if (!n) return '0';
  return n.toLocaleString('en');
}

const PROVIDER_COLOR = {
  openai:     { bg: '#E8F5E9', color: '#1B5E20' },
  elevenlabs: { bg: '#FFF3E0', color: '#E65100' },
};

const SOURCE_COLOR = {
  web:       { bg: '#EDE9FE', color: '#5B21B6' },
  whatsapp:  { bg: '#E8F5E9', color: '#1B5E20' },
};

function Badge({ label, colors }) {
  return (
    <span style={{ display: 'inline-block', padding: '0.15rem 0.5rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700, background: colors.bg, color: colors.color, whiteSpace: 'nowrap' }}>
      {label}
    </span>
  );
}

// ── Detail Modal ──────────────────────────────────────────────────────────────

function DetailModal({ row, onClose }) {
  if (!row) return null;
  const user = row.profile;
  const cost = row.cost_usd_micro ? (row.cost_usd_micro / 1_000_000).toFixed(6) : null;

  return (
    <Modal isOpen={true} onClose={onClose} title="LLM Call Details" maxWidth="860px">
      {/* Overview */}
      <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
        <Field label="User"        value={user ? `${user.display_name || '—'} (${user.email || '—'})` : row.user_id || '–'} />
        <Field label="Timestamp"   value={fmtTs(row.created_at)} />
        <Field label="Source"      value={<Badge label={row.source || 'whatsapp'} colors={SOURCE_COLOR[row.source] || SOURCE_COLOR.web} />} />
        <Field label="Call type"   value={row.call_type} mono />
        <Field label="Provider"    value={<Badge label={row.provider} colors={PROVIDER_COLOR[row.provider] || PROVIDER_COLOR.openai} />} />
        <Field label="Model"       value={row.model || '–'} mono />
        <Field label="Entity type" value={row.entity_type || '–'} mono />
        <Field label="Entity ID"   value={row.entity_id   || '–'} mono />
        <Field label="Session ID"  value={row.session_id  || '–'} mono />
        <Field label="Phone / WA"  value={row.phone_number || '–'} />
      </section>

      {/* Tokens & Cost */}
      <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '0.75rem', marginBottom: '1rem', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem 1rem' }}>
        <Stat label="Tokens in"    value={fmtTokens(row.tokens_in)} />
        <Stat label="Tokens out"   value={fmtTokens(row.tokens_out)} />
        <Stat label="Total tokens" value={fmtTokens(row.tokens_total)} />
        <Stat label="Cost"         value={cost ? `$${cost}` : (row.audio_seconds ? `${Number(row.audio_seconds).toFixed(2)}s audio` : '–')} accent />
      </section>

      {/* Prompt */}
      {row.prompt_text && (
        <section style={{ marginBottom: '0.75rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>Prompt sent to AI</div>
          <pre style={{ background: '#F8F7F5', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem', fontSize: '0.78rem', lineHeight: 1.6, maxHeight: 300, overflowY: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: 0, fontFamily: 'monospace' }}>
            {row.prompt_text}
          </pre>
        </section>
      )}

      {/* Response */}
      {row.response_text && (
        <section>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>Response from AI</div>
          <pre style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 'var(--radius-md)', padding: '0.85rem', fontSize: '0.78rem', lineHeight: 1.6, maxHeight: 300, overflowY: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: 0, fontFamily: 'monospace' }}>
            {row.response_text}
          </pre>
        </section>
      )}

      {!row.prompt_text && !row.response_text && (
        <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.875rem' }}>No prompt / response text recorded (WhatsApp call or pre-migration row).</p>
      )}
    </Modal>
  );
}

function Field({ label, value, mono }) {
  return (
    <div>
      <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>{label}</div>
      <div style={{ fontSize: '0.875rem', fontWeight: 500, fontFamily: mono ? 'monospace' : undefined, color: 'var(--text-primary)', wordBreak: 'break-all' }}>{value || '–'}</div>
    </div>
  );
}

function Stat({ label, value, accent }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: accent ? 'var(--accent)' : 'var(--text-primary)' }}>{value}</div>
      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{label}</div>
    </div>
  );
}

// ── User Summary Panel ────────────────────────────────────────────────────────

function UserSummary({ byUser, activeUserId, onSelect }) {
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

// ── Shared row renderer ───────────────────────────────────────────────────────

const TH_STYLE = { padding: '0.6rem 0.85rem', textAlign: 'left', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', whiteSpace: 'nowrap' };

function UsageRow({ row, onDetail, indent }) {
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

function BundleRow({ bundle, onDetail }) {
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

// ── WorkflowRow — groups upload sessions + generate call into one cost line ───

function WorkflowRow({ genGroup, uploadGroups, onDetail }) {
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

function RowList({ rows, onDetail }) {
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

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function LLMUsagePage() {
  const { isSuperAdmin } = useApp();

  const [allRows,   setAllRows]   = useState([]);
  const [total,     setTotal]     = useState(0);
  const [totalCost, setTotalCost] = useState(0);
  const [totalTok,  setTotalTok]  = useState(0);
  const [byUser,    setByUser]    = useState([]);
  const [loading,     setLoading]     = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore,     setHasMore]     = useState(true);
  const [detail,      setDetail]      = useState(null);
  const offsetRef     = useRef(0);
  const busyRef       = useRef(false);
  const sentinelRef   = useRef(null);

  const [filterSource,   setFilterSource]   = useState('web');
  const [filterProvider, setFilterProvider] = useState('');
  const [filterCallType, setFilterCallType] = useState('');
  const [filterFrom,     setFilterFrom]     = useState('');
  const [filterTo,       setFilterTo]       = useState('');
  const [filterUserId,   setFilterUserId]   = useState('');

  const buildParams = useCallback((offset) => {
    const p = new URLSearchParams({ limit: PAGE_SIZE, offset });
    if (filterSource)   p.set('source',   filterSource);
    if (filterProvider) p.set('provider', filterProvider);
    if (filterCallType) p.set('callType', filterCallType);
    if (filterFrom)     p.set('from',     filterFrom + 'T00:00:00');
    if (filterTo)       p.set('to',       filterTo   + 'T23:59:59');
    if (filterUserId)   p.set('userId',   filterUserId);
    return p;
  }, [filterSource, filterProvider, filterCallType, filterFrom, filterTo, filterUserId]);

  // Reset and fetch from scratch (filter change or manual refresh)
  const fetchInitial = useCallback(async () => {
    setLoading(true);
    setAllRows([]);
    offsetRef.current = 0;
    setHasMore(true);
    busyRef.current = false;
    try {
      const res = await apiFetch(`/api/superadmin/llm-usage?${buildParams(0)}`);
      if (res.ok) {
        const d = await res.json();
        const rows = d.rows || [];
        setAllRows(rows);
        setTotal(d.total || 0);
        setTotalCost(d.totalCostMicro || 0);
        setTotalTok(d.totalTokens || 0);
        setByUser(d.byUser || []);
        setHasMore(rows.length === PAGE_SIZE);
        offsetRef.current = rows.length;
      }
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  // Append next page (called by IntersectionObserver)
  const loadMore = useCallback(async () => {
    if (busyRef.current || !hasMore || loading) return;
    busyRef.current = true;
    setLoadingMore(true);
    try {
      const res = await apiFetch(`/api/superadmin/llm-usage?${buildParams(offsetRef.current)}`);
      if (res.ok) {
        const d = await res.json();
        const rows = d.rows || [];
        setAllRows(prev => [...prev, ...rows]);
        setHasMore(rows.length === PAGE_SIZE);
        offsetRef.current += rows.length;
      }
    } finally {
      busyRef.current = false;
      setLoadingMore(false);
    }
  }, [buildParams, hasMore, loading]);

  // Re-fetch when filters change
  useEffect(() => { fetchInitial(); }, [fetchInitial]);

  // IntersectionObserver — reconnects after every load so it re-fires if sentinel is still visible
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading || loadingMore) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) loadMore(); },
      { rootMargin: '400px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMore, hasMore, loading, loadingMore]);

  if (!isSuperAdmin) {
    return (
      <div className="container" style={{ paddingTop: '2.5rem', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--danger)' }}>Access Denied</h2>
        <Link href="/superadmin" className="btn btn-secondary" style={{ marginTop: '1rem' }}>Back</Link>
      </div>
    );
  }

  return (
    <div className="container">
      <div style={{ padding: '0.85rem 0 0.25rem' }}>
        <Link href="/superadmin" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.825rem', fontWeight: 600 }}>
          <ArrowLeft size={15} /> Back to Dashboard
        </Link>
      </div>

      <div className="page-header" style={{ padding: '0.5rem 0 1rem' }}>
        <div className="page-header-row">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#7c3aed', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', marginBottom: '0.15rem' }}>
              <Cpu size={15} /> Superadmin
            </div>
            <h1 className="page-title">LLM Usage</h1>
            <p className="page-subtitle">{fmtNum(total)} calls · {fmtCost(totalCost)} total · {fmtNum(totalTok)} tokens</p>
          </div>
          <button type="button" onClick={fetchInitial} className="btn btn-secondary btn-sm" disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <form onSubmit={e => { e.preventDefault(); fetchInitial(); }} className="card" style={{ marginBottom: '1.25rem', padding: '1rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(180px,100%),1fr))', gap: '0.65rem', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Source</label>
            <select className="form-control form-control-sm" value={filterSource} onChange={e => setFilterSource(e.target.value)}>
              <option value="">All</option>
              <option value="web">Web app</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Provider</label>
            <select className="form-control form-control-sm" value={filterProvider} onChange={e => setFilterProvider(e.target.value)}>
              <option value="">All</option>
              <option value="openai">OpenAI</option>
              <option value="elevenlabs">ElevenLabs</option>
            </select>
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Call type</label>
            <input maxLength={LIMIT.search} type="text" className="form-control form-control-sm" placeholder="e.g. transcribe" value={filterCallType} onChange={e => setFilterCallType(e.target.value)} />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">From</label>
            <input type="date" className="form-control form-control-sm" value={filterFrom} onChange={e => setFilterFrom(e.target.value)} />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">To</label>
            <input type="date" className="form-control form-control-sm" value={filterTo} onChange={e => setFilterTo(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="submit" className="btn btn-primary btn-sm">Filter</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setFilterSource('web'); setFilterProvider(''); setFilterCallType(''); setFilterFrom(''); setFilterTo(''); setFilterUserId(''); }}>Reset</button>
          </div>
        </div>
      </form>

      {/* Per-user breakdown */}
      {!filterUserId && byUser.length > 0 && (
        <UserSummary byUser={byUser} activeUserId={filterUserId} onSelect={setFilterUserId} />
      )}

      {/* Active user filter banner */}
      {filterUserId && byUser.length > 0 && (() => {
        const u = byUser.find(x => x.user_id === filterUserId);
        if (!u) return null;
        const name = u.display_name || u.email || filterUserId.slice(0, 8);
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.65rem 1rem', marginBottom: '1rem', background: 'var(--accent-light)', border: '1px solid var(--accent-border)', borderRadius: 'var(--radius-md)' }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--accent)', flex: 1 }}>
              Filtering by: <strong>{name}</strong> · {fmtCost(u.cost)} · {fmtNum(u.calls)} calls · {fmtNum(u.tokens)} tokens
            </span>
            <button type="button" onClick={() => setFilterUserId('')} style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--accent)', fontWeight: 700, fontSize: '0.825rem' }}>
              × Clear
            </button>
          </div>
        );
      })()}

      {/* Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            <RefreshCw size={22} className="animate-spin" style={{ marginBottom: '0.5rem' }} />
            <p style={{ margin: 0 }}>Loading…</p>
          </div>
        ) : allRows.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>No records found.</div>
        ) : (
          <RowList rows={allRows} onDetail={setDetail} />
        )}

        {/* Sentinel — IntersectionObserver anchor */}
        <div ref={sentinelRef} style={{ height: 1 }} />

        {/* Load more footer */}
        {!loading && allRows.length > 0 && (
          <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-subtle)' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Showing {fmtNum(allRows.length)} of {fmtNum(total)}
            </span>
            {hasMore ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={loadMore}
                disabled={loadingMore}
              >
                {loadingMore
                  ? <><RefreshCw size={13} className="animate-spin" /> Loading…</>
                  : 'Load more'}
              </button>
            ) : (
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>All records loaded</span>
            )}
          </div>
        )}
      </div>

      <DetailModal row={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
