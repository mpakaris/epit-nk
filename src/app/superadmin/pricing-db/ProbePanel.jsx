'use client';

import { useState } from 'react';
import { Loader2, FlaskConical } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

export function ProbePanel() {
  const [probeUrl, setProbeUrl] = useState('https://epitoanyag.hu/epitoanyag/ereszcsatorna-c651023');
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState(null);
  const [probeError, setProbeError] = useState(null);

  const runProbe = async () => {
    setProbing(true);
    setProbeResult(null);
    setProbeError(null);
    try {
      const res = await apiFetch('/api/pricing/probe', { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: probeUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');
      setProbeResult(data);
    } catch (err) {
      setProbeError(err.message);
    } finally {
      setProbing(false);
    }
  };

  return (
    <section style={{ background: '#fff', borderRadius: 20, border: '1px solid #EDEBE5', padding: '20px 24px', marginTop: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <FlaskConical size={16} color="#d97706" />
        <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>URL Probe</h2>
        <span style={{ fontSize: 11, color: '#8A8F98', background: '#F0EDE8', padding: '2px 8px', borderRadius: 8, fontWeight: 600 }}>debug</span>
      </div>
      <p style={{ fontSize: 13, color: '#5A5F68', margin: '0 0 12px' }}>
        Fetch any URL and inspect: meta tags, link patterns, and price text — to verify scraper assumptions.
      </p>
      <div style={{ display: 'flex', gap: 8 }}>
        <input maxLength={LIMIT.url}
          type="text"
          value={probeUrl}
          onChange={e => setProbeUrl(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && runProbe()}
          style={{ flex: 1, height: 40, padding: '0 14px', borderRadius: 20, border: '1px solid #E0DDD8', fontSize: 13, outline: 'none' }}
        />
        <button
          onClick={runProbe}
          disabled={probing}
          style={{
            height: 40, padding: '0 18px', borderRadius: 20, border: 'none',
            background: probing ? '#8A8F98' : '#d97706', color: '#fff',
            fontSize: 13, fontWeight: 700, cursor: probing ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', gap: 6,
          }}
        >
          {probing ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <FlaskConical size={14} />}
          {probing ? 'Probing...' : 'Probe'}
        </button>
      </div>

      {probeError && (
        <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 10, background: '#FFF2F4', color: '#B8456B', fontSize: 13 }}>
          {probeError}
        </div>
      )}

      {probeResult && (
        <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#5A5F68' }}>
            <span>Status: <strong style={{ color: probeResult.status === 200 ? '#0A7F72' : '#B8456B' }}>{probeResult.status}</strong></span>
            <span>HTML size: <strong>{Math.round(probeResult.htmlLength / 1024)} KB</strong></span>
            <span>Product link candidates: <strong style={{ color: probeResult.productLinkCandidates?.length ? '#0A7F72' : '#B8456B' }}>
              {probeResult.productLinkCandidates?.length ?? 0}
            </strong></span>
            <span>Category links: <strong>{probeResult.categoryLinkCandidates?.length ?? 0}</strong></span>
          </div>

          {probeResult.productLinkCandidates?.length > 0 && (
            <div>
              <p style={{ fontSize: 12, fontWeight: 700, color: '#0A7F72', margin: '0 0 6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                ✓ Product link candidates ({probeResult.productLinkCandidates.length})
              </p>
              <div style={{ background: '#F0F9F7', borderRadius: 8, padding: '10px 12px', maxHeight: 160, overflow: 'auto' }}>
                {probeResult.productLinkCandidates.map((l, i) => (
                  <div key={i} style={{ fontSize: 11, fontFamily: 'monospace', color: '#0E1116', marginBottom: 2 }}>{l}</div>
                ))}
              </div>
            </div>
          )}

          {(!probeResult.productLinkCandidates?.length) && (
            <div style={{ padding: '10px 14px', borderRadius: 10, background: '#FFF8E1', border: '1px solid #FECF6A', fontSize: 13 }}>
              <strong>⚠ No product link candidates found.</strong> The URL pattern assumed in the adapter
              doesn&apos;t match. Check &quot;All internal links&quot; below to find the real pattern.
            </div>
          )}

          <div>
            <p style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', margin: '0 0 6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Meta tags ({Object.keys(probeResult.metaTags || {}).length})
            </p>
            <div style={{ background: '#F7F6F4', borderRadius: 8, padding: '10px 12px', maxHeight: 200, overflow: 'auto' }}>
              {Object.entries(probeResult.metaTags || {}).map(([k, v]) => (
                <div key={k} style={{ fontSize: 11, fontFamily: 'monospace', color: '#0E1116', marginBottom: 2 }}>
                  <span style={{ color: '#6D3FD1' }}>{k}</span>: {v}
                </div>
              ))}
            </div>
          </div>

          <div>
            <p style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', margin: '0 0 6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Sample internal links (first 30)
            </p>
            <div style={{ background: '#F7F6F4', borderRadius: 8, padding: '10px 12px', maxHeight: 200, overflow: 'auto' }}>
              {(probeResult.sampleLinks || []).map((l, i) => (
                <div key={i} style={{ fontSize: 11, fontFamily: 'monospace', color: '#0E1116', marginBottom: 2 }}>{l}</div>
              ))}
            </div>
          </div>

          {probeResult.pricePatterns?.length > 0 && (
            <div>
              <p style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', margin: '0 0 6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Price patterns found in HTML
              </p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {probeResult.pricePatterns.map((p, i) => (
                  <span key={i} style={{ fontSize: 11, background: '#F0F0F2', padding: '2px 8px', borderRadius: 6, fontFamily: 'monospace' }}>{p}</span>
                ))}
              </div>
            </div>
          )}

          <div>
            <p style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', margin: '0 0 6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Body text sample (first 3000 chars)
            </p>
            <pre style={{ fontSize: 11, background: '#F7F6F4', borderRadius: 8, padding: '10px 12px', maxHeight: 200, overflow: 'auto', margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: '#3A4050' }}>
              {probeResult.bodyTextSample}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
