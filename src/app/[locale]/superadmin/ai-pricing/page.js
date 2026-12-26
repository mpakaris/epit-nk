'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import Modal from '@/components/Modal';
import { ArrowLeft, DollarSign, Save, RefreshCw, Check, History, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { apiFetch } from '@/lib/apiFetch';

// Convert stored cost_usd (per single unit) to display unit
function toDisplay(metric, costUsd) {
  const n = Number(costUsd);
  if (metric === 'audio_seconds') return (n * 3600).toFixed(6);   // per hour
  return (n * 1_000_000).toFixed(6);                               // per million tokens
}

// Convert display value back to cost_usd per single unit
function fromDisplay(metric, display) {
  const n = Number(display);
  if (metric === 'audio_seconds') return n / 3600;
  return n / 1_000_000;
}

function metricLabel(metric) {
  if (metric === 'audio_seconds')       return 'per hour of audio';
  if (metric === 'input_tokens')        return 'per 1M input tokens';
  if (metric === 'output_tokens')       return 'per 1M output tokens';
  if (metric === 'input_tokens_vision') return 'per 1M input tokens (vision)';
  if (metric === 'output_tokens_vision')return 'per 1M output tokens (vision)';
  return metric;
}

function fmtUpdated(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleString('en-GB', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
}

// ── History Modal ─────────────────────────────────────────────────────────────

function HistoryModal({ rate, onClose }) {
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch(`/api/superadmin/ai-pricing?rateId=${rate.id}`)
      .then(r => r.json())
      .then(d => setHistory(d.history || []))
      .finally(() => setLoading(false));
  }, [rate.id]);

  const title = `${rate.provider} · ${rate.model} · ${metricLabel(rate.metric)}`;

  return (
    <Modal isOpen={true} onClose={onClose} title="Price History" maxWidth="560px">
      <p style={{ margin: '0 0 1rem', fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
        <strong>{title}</strong> — current: <strong>${toDisplay(rate.metric, rate.cost_usd)}</strong>
      </p>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
          <RefreshCw size={18} className="animate-spin" />
        </div>
      ) : history.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          No price changes recorded yet.
          <br /><span style={{ fontSize: '0.78rem' }}>Changes are logged the next time you save a new value.</span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
          {history.map((h, i) => {
            const before = h.cost_usd_before != null ? toDisplay(rate.metric, h.cost_usd_before) : null;
            const after  = toDisplay(rate.metric, h.cost_usd_after);
            const diff   = h.cost_usd_before != null ? Number(h.cost_usd_after) - Number(h.cost_usd_before) : null;
            const up     = diff > 0;
            const down   = diff < 0;
            const who    = h.changed_by_profile?.display_name || h.changed_by_profile?.email || 'Unknown';
            const when   = new Date(h.changed_at).toLocaleString('en-GB', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });

            return (
              <div key={h.id} style={{ display: 'flex', gap: '0.75rem', padding: '0.85rem 0', borderBottom: i < history.length - 1 ? '1px solid var(--border-subtle)' : 'none' }}>
                {/* Direction icon */}
                <div style={{ flexShrink: 0, width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: up ? '#FEF2F2' : down ? '#F0FDF4' : 'var(--bg-subtle)' }}>
                  {up   ? <TrendingUp  size={16} color="var(--danger-text)"  /> :
                   down ? <TrendingDown size={16} color="var(--success-text)" /> :
                          <Minus        size={16} color="var(--text-muted)"    />}
                </div>
                {/* Content */}
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
                    {before != null ? (
                      <>
                        <span style={{ fontFamily: 'monospace', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-secondary)', textDecoration: 'line-through' }}>${before}</span>
                        <span style={{ color: 'var(--text-muted)' }}>→</span>
                      </>
                    ) : null}
                    <span style={{ fontFamily: 'monospace', fontSize: '0.95rem', fontWeight: 700, color: up ? 'var(--danger-text)' : down ? 'var(--success-text)' : 'var(--text-primary)' }}>
                      ${after}
                    </span>
                    {diff != null && diff !== 0 && (
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: up ? 'var(--danger-text)' : 'var(--success-text)' }}>
                        ({up ? '+' : ''}{(diff * (rate.metric === 'audio_seconds' ? 3600 : 1_000_000)).toFixed(6)})
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {when} · by {who}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

// ── Rate Row ──────────────────────────────────────────────────────────────────

function RateRow({ rate, onSaved, onShowHistory }) {
  const [val,     setVal]     = useState(() => toDisplay(rate.metric, rate.cost_usd));
  const [saving,  setSaving]  = useState(false);
  const [saved,   setSaved]   = useState(false);
  const [error,   setError]   = useState('');

  const dirty = val !== toDisplay(rate.metric, rate.cost_usd);

  async function save() {
    const cost = fromDisplay(rate.metric, val);
    if (!isFinite(cost) || cost < 0) { setError('Invalid value'); return; }
    setSaving(true); setError('');
    try {
      const res = await apiFetch('/api/superadmin/ai-pricing', { quiet: true,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: rate.id, cost_usd: cost, notes: rate.notes }),
      });
      if (!res.ok) { const d = await res.json(); setError(d.error || 'Save failed'); return; }
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
      <td style={{ padding: '0.75rem 1rem' }}>
        <span style={{ fontFamily: 'monospace', fontSize: '0.825rem', background: 'var(--bg-subtle)', padding: '0.15rem 0.4rem', borderRadius: 4 }}>
          {rate.model}
        </span>
      </td>
      <td style={{ padding: '0.75rem 1rem', fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
        {metricLabel(rate.metric)}
      </td>
      <td style={{ padding: '0.75rem 1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ fontSize: '0.825rem', color: 'var(--text-muted)' }}>$</span>
          <input
            type="number"
            step="0.000001"
            min="0"
            value={val}
            onChange={e => { setVal(e.target.value); setError(''); setSaved(false); }}
            style={{ width: 130, height: 36, border: `1.5px solid ${dirty ? 'var(--accent)' : 'var(--border-subtle)'}`, borderRadius: 8, padding: '0 0.5rem', fontSize: '0.9rem', fontFamily: 'monospace', outline: 'none', background: dirty ? 'var(--accent-light)' : '#fff' }}
          />
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
            {metricLabel(rate.metric)}
          </span>
        </div>
        {error && <div style={{ fontSize: '0.75rem', color: 'var(--danger-text)', marginTop: 4 }}>{error}</div>}
      </td>
      <td style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        {fmtUpdated(rate.updated_at)}
      </td>
      <td style={{ padding: '0.75rem 1rem' }}>
        {saved ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--success-text)', fontSize: '0.825rem', fontWeight: 600 }}>
            <Check size={14} /> Saved
          </span>
        ) : (
          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
            <button
              type="button"
              onClick={save}
              disabled={!dirty || saving}
              className="btn btn-primary btn-sm"
              style={{ opacity: !dirty ? 0.4 : 1 }}
            >
              {saving ? <RefreshCw size={13} className="animate-spin" /> : <Save size={13} />}
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => onShowHistory(rate)}
              className="btn btn-secondary btn-sm"
              title="View price history"
            >
              <History size={13} />
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}

export default function AIPricingPage() {
  const { isSuperAdmin } = useApp();
  const [rates,       setRates]       = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [rev,         setRev]         = useState(0);
  const [historyRate, setHistoryRate] = useState(null);

  useEffect(() => {
    setLoading(true);
    apiFetch('/api/superadmin/ai-pricing')
      .then(r => r.json())
      .then(d => setRates(d.rates || []))
      .finally(() => setLoading(false));
  }, [rev]);

  if (!isSuperAdmin) {
    return (
      <div className="container" style={{ paddingTop: '2.5rem', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--danger)' }}>Access Denied</h2>
        <Link href="/superadmin" className="btn btn-secondary" style={{ marginTop: '1rem' }}>Back</Link>
      </div>
    );
  }

  // Group by provider
  const byProvider = {};
  for (const r of rates) {
    if (!byProvider[r.provider]) byProvider[r.provider] = [];
    byProvider[r.provider].push(r);
  }

  const PROVIDER_LABEL = { openai: 'OpenAI', elevenlabs: 'ElevenLabs' };

  return (
    <div className="container">
      <div style={{ padding: '0.85rem 0 0.25rem' }}>
        <Link href="/superadmin" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.825rem', fontWeight: 600 }}>
          <ArrowLeft size={15} /> Back to Dashboard
        </Link>
      </div>

      <div className="page-header" style={{ padding: '0.5rem 0 1.5rem' }}>
        <div className="page-header-row">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#d97706', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', marginBottom: '0.15rem' }}>
              <DollarSign size={15} /> Superadmin
            </div>
            <h1 className="page-title">AI Pricing</h1>
            <p className="page-subtitle">Cost rates used for LLM usage tracking. Changes take effect within 5 minutes.</p>
          </div>
          <button type="button" onClick={() => setRev(r => r + 1)} className="btn btn-secondary btn-sm" disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          <RefreshCw size={22} className="animate-spin" />
        </div>
      ) : (
        Object.entries(byProvider).map(([provider, provRates]) => (
          <div key={provider} className="card" style={{ marginBottom: '1.5rem', padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '0.85rem 1rem', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                {PROVIDER_LABEL[provider] || provider}
              </span>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  {['Model', 'Metric', 'Price (USD)', 'Last updated', ''].map(h => (
                    <th key={h} style={{ padding: '0.5rem 1rem', textAlign: 'left', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {provRates.map(rate => (
                  <RateRow key={rate.id} rate={rate} onSaved={() => setRev(r => r + 1)} onShowHistory={setHistoryRate} />
                ))}
              </tbody>
            </table>
          </div>
        ))
      )}

      {historyRate && (
        <HistoryModal rate={historyRate} onClose={() => setHistoryRate(null)} />
      )}
    </div>
  );
}
