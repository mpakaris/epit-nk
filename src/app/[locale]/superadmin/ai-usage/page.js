'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { ArrowLeft, BrainCircuit, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { apiFetch } from '@/lib/apiFetch';

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('hu-HU', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

function tierLabel(tier) {
  if (!tier) return '—';
  if (tier === 'premium') return 'Premium';
  if (tier === 'trial')   return 'Trial';
  return 'Basic';
}

function tierColor(tier) {
  if (tier === 'premium') return '#059669';
  if (tier === 'trial')   return '#d97706';
  return 'var(--text-muted)';
}

function prevMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function nextMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function fmtMonthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long' });
}

const TH = { padding: '0.6rem 0.85rem', textAlign: 'left', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', whiteSpace: 'nowrap' };

export default function AiUsagePage() {
  const { isSuperAdmin, loading } = useApp();

  const currentYm = new Date().toISOString().slice(0, 7);
  const [month,    setMonth]    = useState(currentYm);
  const [rows,     setRows]     = useState([]);
  const [fetching, setFetching] = useState(false);

  const load = useCallback(async () => {
    setFetching(true);
    try {
      const res  = await apiFetch(`/api/superadmin/ai-usage?month=${month}`);
      const data = await res.json();
      setRows(data.rows || []);
    } finally {
      setFetching(false);
    }
  }, [month]);

  useEffect(() => { if (isSuperAdmin) load(); }, [isSuperAdmin, load]);

  const goTo = setMonth;

  if (loading) return (
    <div className="container" style={{ paddingTop: '3rem', color: 'var(--text-muted)' }}>Loading…</div>
  );
  if (!isSuperAdmin) return (
    <div className="container" style={{ paddingTop: '2.5rem', textAlign: 'center' }}>
      <h2 style={{ color: 'var(--danger)' }}>Access Denied</h2>
    </div>
  );

  const totalCalls = rows.reduce((s, r) => s + (r.call_count || 0), 0);

  return (
    <div className="container" style={{ paddingBottom: '3rem' }}>

      <div style={{ padding: '0.85rem 0 0.25rem' }}>
        <Link href="/superadmin" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.825rem', fontWeight: 600 }}>
          <ArrowLeft size={15} /> Back to Dashboard
        </Link>
      </div>

      <div className="page-header" style={{ padding: '0.5rem 0 1rem' }}>
        <div className="page-header-row">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#7c3aed', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', marginBottom: '0.15rem' }}>
              <BrainCircuit size={15} /> Superadmin
            </div>
            <h1 className="page-title">AI használat</h1>
            <p className="page-subtitle">
              {fmtMonthLabel(month)} · {totalCalls} hívás összesen
            </p>
          </div>
          <button
            type="button"
            onClick={() => load()}
            className="btn btn-secondary btn-sm"
            disabled={fetching}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
          >
            <RefreshCw size={14} style={{ animation: fetching ? 'spin 1s linear infinite' : 'none' }} />
            Frissítés
          </button>
        </div>
      </div>

      {/* Month picker */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => goTo(prevMonth(month))}
          disabled={fetching}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
        >
          <ChevronLeft size={14} /> Előző
        </button>
        <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', minWidth: 160, textAlign: 'center' }}>
          {fmtMonthLabel(month)}
        </span>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => goTo(nextMonth(month))}
          disabled={fetching || month >= currentYm}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
        >
          Következő <ChevronRight size={14} />
        </button>
      </div>

      {/* Summary stat */}
      {rows.length > 0 && (
        <div style={{ display: 'flex', gap: '0.65rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <div className="card" style={{ padding: '0.5rem 0.9rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <BrainCircuit size={14} color="#7c3aed" />
            <span style={{ fontSize: '0.825rem', fontWeight: 700 }}>{totalCalls} AI hívás</span>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{rows.length} felhasználótól</span>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="card" style={{ overflow: 'hidden', marginBottom: '1rem' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.825rem' }}>
          <thead>
            <tr style={{ background: 'var(--bg-subtle)', borderBottom: '1.5px solid var(--border)' }}>
              <th style={TH}>Felhasználó</th>
              <th style={TH}>Csomag</th>
              <th style={{ ...TH, textAlign: 'right' }}>AI hívások</th>
              <th style={TH}>Utolsó használat</th>
            </tr>
          </thead>
          <tbody>
            {fetching && rows.length === 0 && (
              <tr>
                <td colSpan={4} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Betöltés…
                </td>
              </tr>
            )}
            {!fetching && rows.length === 0 && (
              <tr>
                <td colSpan={4} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Ebben a hónapban nincs AI aktivitás.
                </td>
              </tr>
            )}
            {rows.map(row => {
              const profile = row.profiles || {};
              const name    = profile.display_name || profile.email || row.user_id?.slice(0, 8) || '—';
              const email   = profile.display_name ? profile.email : null;
              const tier    = profile.subscription_tier || null;
              return (
                <tr key={row.user_id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '0.55rem 0.85rem' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.825rem', color: 'var(--text-primary)' }}>{name}</div>
                    {email && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 1 }}>{email}</div>}
                  </td>
                  <td style={{ padding: '0.55rem 0.85rem' }}>
                    <span style={{ padding: '2px 8px', borderRadius: 999, background: 'var(--bg-subtle)', fontSize: '0.75rem', fontWeight: 700, color: tierColor(tier) }}>
                      {tierLabel(tier)}
                    </span>
                  </td>
                  <td style={{ padding: '0.55rem 0.85rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, fontSize: '0.875rem', color: (row.call_count || 0) >= 50 ? 'var(--danger-text)' : 'var(--text-primary)' }}>
                    {row.call_count || 0}
                  </td>
                  <td style={{ padding: '0.55rem 0.85rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {fmtDate(row.updated_at)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

    </div>
  );
}
