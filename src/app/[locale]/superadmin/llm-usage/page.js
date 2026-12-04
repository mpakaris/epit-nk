'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import Modal from '@/components/Modal';
import { ArrowLeft, Cpu, RefreshCw, ChevronLeft, ChevronRight, X } from 'lucide-react';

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
      <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
        <Field label="User"        value={user ? `${user.display_name || '—'} (${user.email || '—'})` : row.user_id || '–'} />
        <Field label="Timestamp"   value={fmtTs(row.created_at)} />
        <Field label="Call type"   value={row.call_type} mono />
        <Field label="Source"      value={<Badge label={row.source || 'whatsapp'} colors={SOURCE_COLOR[row.source] || SOURCE_COLOR.web} />} />
        <Field label="Provider"    value={<Badge label={row.provider} colors={PROVIDER_COLOR[row.provider] || PROVIDER_COLOR.openai} />} />
        <Field label="Model"       value={row.model || '–'} mono />
        <Field label="Entity"      value={row.entity_type ? `${row.entity_type} / ${(row.entity_id || '').slice(0, 8)}…` : '–'} mono />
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

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function LLMUsagePage() {
  const { isSuperAdmin } = useApp();

  const [rows,    setRows]    = useState([]);
  const [total,   setTotal]   = useState(0);
  const [totalCost, setTotalCost] = useState(0);
  const [totalTok,  setTotalTok]  = useState(0);
  const [byUser,  setByUser]  = useState([]);
  const [loading, setLoading] = useState(false);
  const [page,    setPage]    = useState(0);
  const [detail,  setDetail]  = useState(null);

  const [filterSource,   setFilterSource]   = useState('web');
  const [filterProvider, setFilterProvider] = useState('');
  const [filterCallType, setFilterCallType] = useState('');
  const [filterFrom,     setFilterFrom]     = useState('');
  const [filterTo,       setFilterTo]       = useState('');
  const [filterUserId,   setFilterUserId]   = useState('');

  const fetchRows = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: PAGE_SIZE, offset: page * PAGE_SIZE });
      if (filterSource)   params.set('source',    filterSource);
      if (filterProvider) params.set('provider',  filterProvider);
      if (filterCallType) params.set('callType',  filterCallType);
      if (filterFrom)     params.set('from',      filterFrom + 'T00:00:00');
      if (filterTo)       params.set('to',        filterTo   + 'T23:59:59');
      if (filterUserId)   params.set('userId',    filterUserId);

      const res = await fetch(`/api/superadmin/llm-usage?${params}`);
      if (res.ok) {
        const d = await res.json();
        setRows(d.rows || []);
        setTotal(d.total || 0);
        setTotalCost(d.totalCostMicro || 0);
        setTotalTok(d.totalTokens || 0);
        setByUser(d.byUser || []);
      }
    } finally {
      setLoading(false);
    }
  }, [page, filterSource, filterProvider, filterCallType, filterFrom, filterTo, filterUserId]);

  useEffect(() => { fetchRows(); }, [fetchRows]);

  if (!isSuperAdmin) {
    return (
      <div className="container" style={{ paddingTop: '2.5rem', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--danger)' }}>Access Denied</h2>
        <Link href="/superadmin" className="btn btn-secondary" style={{ marginTop: '1rem' }}>Back</Link>
      </div>
    );
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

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
          <button type="button" onClick={() => { setPage(0); fetchRows(); }} className="btn btn-secondary btn-sm" disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <form onSubmit={e => { e.preventDefault(); setPage(0); fetchRows(); }} className="card" style={{ marginBottom: '1.25rem', padding: '1rem' }}>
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
            <input type="text" className="form-control form-control-sm" placeholder="e.g. transcribe" value={filterCallType} onChange={e => setFilterCallType(e.target.value)} />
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
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setFilterSource('web'); setFilterProvider(''); setFilterCallType(''); setFilterFrom(''); setFilterTo(''); setFilterUserId(''); setPage(0); }}>Reset</button>
          </div>
        </div>
      </form>

      {/* Per-user breakdown */}
      {!filterUserId && byUser.length > 0 && (
        <UserSummary
          byUser={byUser}
          activeUserId={filterUserId}
          onSelect={(uid) => { setFilterUserId(uid); setPage(0); }}
        />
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
            <button type="button" onClick={() => { setFilterUserId(''); setPage(0); }} style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--accent)', fontWeight: 700, fontSize: '0.825rem' }}>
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
        ) : rows.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>No records found.</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.825rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-subtle)' }}>
                {['Timestamp','User','Source','Call type','Provider · Model','Tokens in/out','Cost','Entity'].map(h => (
                  <th key={h} style={{ padding: '0.6rem 0.85rem', textAlign: 'left', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr
                  key={row.id}
                  onClick={() => setDetail(row)}
                  style={{ borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer', transition: 'background 0.1s' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-subtle)'}
                  onMouseLeave={e => e.currentTarget.style.background = ''}
                >
                  <td style={{ padding: '0.65rem 0.85rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontFamily: 'monospace', fontSize: '0.78rem' }}>
                    {fmtTs(row.created_at)}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {row.profile?.display_name || row.profile?.email || row.user_id?.slice(0, 8) || '–'}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem' }}>
                    <Badge label={row.source || 'whatsapp'} colors={SOURCE_COLOR[row.source] || SOURCE_COLOR.web} />
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--text-primary)' }}>
                    {row.call_type}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem' }}>
                    <Badge label={row.provider} colors={PROVIDER_COLOR[row.provider] || PROVIDER_COLOR.openai} />
                    <span style={{ marginLeft: '0.4rem', fontSize: '0.78rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>{row.model}</span>
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                    {row.tokens_in || row.tokens_out
                      ? <>{fmtTokens(row.tokens_in)} <span style={{ color: 'var(--text-muted)' }}>/</span> {fmtTokens(row.tokens_out)}</>
                      : row.audio_seconds
                      ? <span style={{ color: '#E65100' }}>{Number(row.audio_seconds).toFixed(1)}s</span>
                      : '–'}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', fontSize: '0.78rem', fontWeight: 600, color: row.cost_usd_micro > 10000 ? 'var(--danger-text)' : 'var(--text-primary)' }}>
                    {fmtCost(row.cost_usd_micro)}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.78rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                    {row.entity_type ? `${row.entity_type}` : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-subtle)' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Page {page + 1} of {totalPages} · {fmtNum(total)} total
            </span>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0 || loading}>
                <ChevronLeft size={14} /> Prev
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1 || loading}>
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      <DetailModal row={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
