'use client';

import { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import {
  Mail, CheckCircle2, AlertCircle, ChevronLeft, ChevronRight,
  Search, X, RefreshCw,
} from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

const TEMPLATE_LABELS = {
  trial_expiry_7:       '7 days left',
  trial_expiry_3:       '3 days left',
  trial_expiry_1:       '1 day left',
  trial_expiry_0:       'Trial expired',
  collective_invitation:'Collective invitation',
  offer_sent:           'Offer sent',
  invoice_sent:         'Invoice sent',
  portal_link_sent:     'Portal link',
  member_removed:       'Member removed',
  member_blocked:       'Member blocked',
  member_unblocked:     'Member unblocked',
  collective_created:   'Collective created',
};

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('hu-HU', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

export default function EmailLogsPage() {
  const { isSuperAdmin, loading } = useApp();

  const [logs,     setLogs]     = useState([]);
  const [total,    setTotal]    = useState(0);
  const [page,     setPage]     = useState(1);
  const [fetching, setFetching] = useState(false);

  const [template, setTemplate] = useState('');
  const [status,   setStatus]   = useState('');
  const [search,   setSearch]   = useState('');
  const [dSearch,  setDSearch]  = useState('');

  const limit = 50;
  const totalPages = Math.ceil(total / limit);

  const load = useCallback(async (p = 1) => {
    setFetching(true);
    try {
      const params = new URLSearchParams({ page: p });
      if (template) params.set('template', template);
      if (status)   params.set('status',   status);
      if (dSearch)  params.set('search',   dSearch);
      const res  = await apiFetch(`/api/superadmin/email-logs?${params}`);
      const data = await res.json();
      setLogs(data.logs || []);
      setTotal(data.total || 0);
      setPage(p);
    } finally {
      setFetching(false);
    }
  }, [template, status, dSearch]);

  useEffect(() => { if (isSuperAdmin) load(1); }, [isSuperAdmin, load]);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  if (loading) return <div className="container" style={{ paddingTop: '3rem', color: 'var(--text-muted)' }}>Loading…</div>;
  if (!isSuperAdmin) return <div className="container" style={{ paddingTop: '2.5rem', textAlign: 'center' }}><h2 style={{ color: 'var(--danger)' }}>Access Denied</h2></div>;

  const sentCount   = logs.filter(l => l.status === 'sent').length;
  const failedCount = logs.filter(l => l.status === 'failed').length;

  return (
    <div className="container" style={{ paddingBottom: '3rem' }}>

      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#0369a1', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', marginBottom: '0.15rem' }}>
          <Mail size={15} /> Email Logs
        </div>
        <h1 className="page-title">Email Logs</h1>
        <p className="page-subtitle">Every email sent by the system — {total} records</p>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginBottom: '1.25rem', alignItems: 'center' }}>

        {/* Search */}
        <div style={{ position: 'relative' }}>
          <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
          <input maxLength={LIMIT.search}
            type="text"
            placeholder="Search by email…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="form-control"
            style={{ paddingLeft: '2rem', width: 220 }}
          />
        </div>

        {/* Template filter */}
        <select
          value={template}
          onChange={e => setTemplate(e.target.value)}
          className="form-control"
          style={{ width: 'auto' }}
        >
          <option value="">All templates</option>
          {Object.entries(TEMPLATE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>

        {/* Status filter */}
        <select
          value={status}
          onChange={e => setStatus(e.target.value)}
          className="form-control"
          style={{ width: 'auto' }}
        >
          <option value="">All statuses</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
        </select>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => load(1)}
          disabled={fetching}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
        >
          <RefreshCw size={13} style={{ animation: fetching ? 'spin 1s linear infinite' : 'none' }} />
          Refresh
        </button>

        {(template || status || dSearch) && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => { setTemplate(''); setStatus(''); setSearch(''); setDSearch(''); }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
          >
            <X size={13} /> Clear
          </button>
        )}
      </div>

      {/* Quick stats */}
      {logs.length > 0 && (
        <div style={{ display: 'flex', gap: '0.65rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <div className="card" style={{ padding: '0.5rem 0.9rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <CheckCircle2 size={14} color="#059669" />
            <span style={{ fontSize: '0.825rem', fontWeight: 700 }}>{sentCount} sent (this page)</span>
          </div>
          {failedCount > 0 && (
            <div className="card" style={{ padding: '0.5rem 0.9rem', display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--danger-bg)', border: '1px solid var(--danger-border)' }}>
              <AlertCircle size={14} color="var(--danger)" />
              <span style={{ fontSize: '0.825rem', fontWeight: 700, color: 'var(--danger)' }}>{failedCount} failed (this page)</span>
            </div>
          )}
        </div>
      )}

      {/* Table */}
      <div className="card" style={{ overflow: 'hidden', marginBottom: '1rem' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.825rem' }}>
          <thead>
            <tr style={{ background: 'var(--bg-subtle)', borderBottom: '1.5px solid var(--border)' }}>
              <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>Sent at</th>
              <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>To</th>
              <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Subject</th>
              <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>Template</th>
              <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  {fetching ? 'Loading…' : 'No emails found.'}
                </td>
              </tr>
            )}
            {logs.map(log => (
              <tr key={log.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '0.55rem 0.85rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{fmtDate(log.created_at)}</td>
                <td style={{ padding: '0.55rem 0.85rem', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.to_email}</td>
                <td style={{ padding: '0.55rem 0.85rem', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{log.subject}</td>
                <td style={{ padding: '0.55rem 0.85rem', whiteSpace: 'nowrap' }}>
                  {log.template_key ? (
                    <span style={{ padding: '2px 8px', borderRadius: 999, background: 'var(--bg-subtle)', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      {TEMPLATE_LABELS[log.template_key] || log.template_key}
                    </span>
                  ) : '—'}
                </td>
                <td style={{ padding: '0.55rem 0.85rem' }}>
                  {log.status === 'sent' ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#059669', fontWeight: 700, fontSize: '0.78rem' }}>
                      <CheckCircle2 size={13} /> Sent
                    </span>
                  ) : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--danger)', fontWeight: 700, fontSize: '0.78rem' }} title={log.error_text || ''}>
                      <AlertCircle size={13} /> Failed
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={page <= 1 || fetching}
            onClick={() => load(page - 1)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
          >
            <ChevronLeft size={14} /> Prev
          </button>
          <span style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            {page} / {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={page >= totalPages || fetching}
            onClick={() => load(page + 1)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
          >
            Next <ChevronRight size={14} />
          </button>
        </div>
      )}

    </div>
  );
}
