'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { ArrowLeft, Hammer, Save, ToggleLeft, ToggleRight, Loader2 } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

const UNIT_LABEL = { 'm²': 'Ft/m²', 'h': 'Ft/h', 'db': 'Ft/db' };

function RateRow({ rate, onSave }) {
  const [rateHuf,  setRateHuf]  = useState(String(rate.rate_huf));
  const [active,   setActive]   = useState(rate.is_active);
  const [saving,   setSaving]   = useState(false);
  const [saved,    setSaved]    = useState(false);
  const dirty = String(rate.rate_huf) !== rateHuf || rate.is_active !== active;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(rate.id, { rate_huf: parseInt(rateHuf, 10), is_active: active });
      setSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px 70px 44px 44px', gap: 10, alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #F1F1F3' }}>
      <div>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#0E1116' }}>{rate.description}</div>
        <div style={{ fontSize: 12, color: '#8A8F97', marginTop: 2 }}>
          {rate.trade} · {rate.unit} · keywords: {rate.keywords.join(', ')}
        </div>
      </div>

      {/* Rate input */}
      <div style={{ position: 'relative' }}>
        <input
          type="number"
          value={rateHuf}
          onChange={e => setRateHuf(e.target.value)}
          style={{ width: '100%', height: 38, border: '1.5px solid #E5E7EB', borderRadius: 10, padding: '0 36px 0 10px', fontSize: 14, fontWeight: 600, color: '#0E1116', boxSizing: 'border-box', outline: 'none', background: dirty ? '#FFFBEB' : '#fff' }}
        />
        <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 10, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>
          {UNIT_LABEL[rate.unit] || 'Ft'}
        </span>
      </div>

      {/* Unit badge */}
      <span style={{ height: 28, padding: '0 10px', borderRadius: 14, background: '#F1F5F9', fontSize: 12, fontWeight: 700, color: '#475569', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        {rate.unit}
      </span>

      {/* Active toggle */}
      <button type="button" onClick={() => setActive(a => !a)} style={{ border: 0, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: active ? '#0A7F72' : '#D1D5DB' }}>
        {active ? <ToggleRight size={28} /> : <ToggleLeft size={28} />}
      </button>

      {/* Save */}
      <button
        type="button"
        onClick={handleSave}
        disabled={!dirty || saving}
        style={{ width: 44, height: 38, border: 0, borderRadius: 10, background: saved ? '#D1FAE5' : dirty ? '#0A7F72' : '#F1F1F3', color: saved ? '#065F46' : dirty ? '#fff' : '#C0BDB8', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: dirty ? 'pointer' : 'default', transition: 'background 0.2s' }}
      >
        {saving ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={16} />}
      </button>
    </div>
  );
}

export default function LabourRatesPage() {
  const { isSuperAdmin, loading } = useApp();
  const [rates,    setRates]    = useState([]);
  const [fetching, setFetching] = useState(true);
  const [error,    setError]    = useState('');
  const [filter,   setFilter]   = useState('');

  useEffect(() => {
    apiFetch('/api/labour-rates', { quiet: true })
      .then(r => r.json())
      .then(d => setRates(d.rates || []))
      .catch(() => setError('Failed to load rates'))
      .finally(() => setFetching(false));
  }, []);

  const handleSave = async (id, fields) => {
    const res  = await apiFetch('/api/labour-rates', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...fields }) });
    const data = await res.json();
    if (res.ok) setRates(prev => prev.map(r => r.id === id ? { ...r, ...data.rate } : r));
  };

  if (loading) return null;
  if (!isSuperAdmin) return <div style={{ padding: 32, color: '#B71C1C' }}>Superadmin only.</div>;

  // Group by trade
  const byTrade = {};
  for (const r of rates) {
    if (!byTrade[r.trade]) byTrade[r.trade] = [];
    byTrade[r.trade].push(r);
  }
  const q = filter.toLowerCase();
  const trades = Object.keys(byTrade).filter(t =>
    !q || t.includes(q) || byTrade[t].some(r => r.description.toLowerCase().includes(q) || r.keywords.some(k => k.includes(q)))
  );

  return (
    <div style={{ padding: '24px 32px', maxWidth: 860, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 28 }}>
        <Link href="../" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36, borderRadius: 10, background: '#F1F1F3', color: '#0E1116', textDecoration: 'none' }}>
          <ArrowLeft size={18} />
        </Link>
        <Hammer size={22} color="#0A7F72" />
        <div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#0E1116', letterSpacing: '-0.02em' }}>Labour Rates</div>
          <div style={{ fontSize: 13, color: '#5A5F68' }}>Default unit prices pre-filled when contractors edit survey labour items</div>
        </div>
      </div>

      {/* Search */}
      <input maxLength={LIMIT.search}
        type="search"
        placeholder="Filter by trade, description or keyword…"
        value={filter}
        onChange={e => setFilter(e.target.value)}
        style={{ width: '100%', height: 44, padding: '0 16px', borderRadius: 14, border: '1.5px solid #E5E7EB', fontSize: 14, color: '#0E1116', outline: 'none', boxSizing: 'border-box', marginBottom: 24, background: '#fff' }}
      />

      {fetching && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#5A5F68', fontSize: 14 }}>
          <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> Loading…
        </div>
      )}
      {error && <div style={{ color: '#B71C1C', fontSize: 14 }}>{error}</div>}

      {/* Grouped list */}
      {!fetching && trades.map(trade => {
        const tradeRates = byTrade[trade].filter(r =>
          !q || r.description.toLowerCase().includes(q) || r.keywords.some(k => k.includes(q))
        );
        if (!tradeRates.length) return null;
        return (
          <div key={trade} style={{ marginBottom: 28, background: '#fff', borderRadius: 16, padding: '16px 20px', boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#5A5F68', marginBottom: 8 }}>
              {trade}
            </div>
            {tradeRates.map(r => <RateRow key={r.id} rate={r} onSave={handleSave} />)}
          </div>
        );
      })}

      {!fetching && trades.length === 0 && (
        <div style={{ fontSize: 14, color: '#5A5F68', textAlign: 'center', padding: '32px 0' }}>No rates match your filter.</div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
