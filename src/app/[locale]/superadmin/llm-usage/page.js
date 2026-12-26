'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { ArrowLeft, Cpu, RefreshCw } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { fmtCost, fmtNum } from './usageFormat';
import { DetailModal } from './UsageParts';
import { UserSummary, RowList } from './UsageRows';

const PAGE_SIZE = 50;

// ── Helpers ───────────────────────────────────────────────────────────────────

// ── Detail Modal ──────────────────────────────────────────────────────────────

// ── User Summary Panel ────────────────────────────────────────────────────────

// ── Shared row renderer ───────────────────────────────────────────────────────

// ── WorkflowRow — groups upload sessions + generate call into one cost line ───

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
