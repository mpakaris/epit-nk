'use client';

import { useState } from 'react';
import { Search, Loader2, BookOpen } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

export function KnowledgeBasePanel() {
  const [query, setQuery] = useState('');
  const [docType, setDocType] = useState('');
  const [source, setSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState(null);
  const [sources, setSources] = useState([]);
  const [showSources, setShowSources] = useState(false);
  const [error, setError] = useState(null);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setAnswer(null);
    setSources([]);
    setShowSources(false);
    setError(null);
    try {
      const res = await apiFetch('/api/knowledge-base/search', { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), doc_type: docType || null, source: source || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');
      setAnswer(data.answer);
      setSources(data.sources || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section style={{ background: '#fff', borderRadius: 20, border: '1px solid #EDEBE5', padding: '20px 24px', marginTop: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <BookOpen size={16} color="#0A7F72" />
        <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Knowledge Base RAG</h2>
        <span style={{ fontSize: 11, color: '#8A8F98', background: '#F0EDE8', padding: '2px 8px', borderRadius: 8, fontWeight: 600 }}>1 703 chunks · Knauf + Mapei</span>
      </div>
      <p style={{ fontSize: 13, color: '#5A5F68', margin: '0 0 14px' }}>
        Ask general construction questions — layer structures, installation procedures, thermal values, fixing methods.
      </p>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input maxLength={LIMIT.search}
          type="text"
          placeholder="pl. Hogyan kell alápincézett lábazatot szigetelni? / How to insulate a pitched roof?"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSearch()}
          style={{ flex: 1, height: 42, padding: '0 16px', borderRadius: 21, border: '1px solid #E0DDD8', fontSize: 14, outline: 'none' }}
        />
        <select
          value={docType}
          onChange={e => setDocType(e.target.value)}
          style={{ height: 42, padding: '0 12px', borderRadius: 21, border: '1px solid #E0DDD8', fontSize: 13, background: '#fff' }}
        >
          <option value="">All types</option>
          <option value="product-data-sheet">Product sheets</option>
          <option value="catalogue">Catalogues</option>
          <option value="technical-drawing">Technical drawings</option>
        </select>
        <button
          onClick={handleSearch}
          disabled={loading || !query.trim()}
          style={{
            height: 42, padding: '0 20px', borderRadius: 21, border: 'none',
            background: loading || !query.trim() ? '#E0DDD8' : '#0A7F72',
            color: '#fff', fontSize: 14, fontWeight: 700,
            cursor: loading || !query.trim() ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap',
          }}
        >
          {loading ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Search size={15} />}
          {loading ? 'Thinking...' : 'Ask'}
        </button>
      </div>

      {error && (
        <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 12, background: '#FFF2F4', color: '#B8456B', fontSize: 13 }}>
          {error}
        </div>
      )}

      {answer && (
        <div style={{ marginTop: 16 }}>
          {/* answer */}
          <div style={{ padding: '16px 20px', borderRadius: 16, background: '#F0F9F7', border: '1px solid #B2E0D8', lineHeight: 1.7 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#0A7F72', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>
              Answer · gpt-4o-mini
            </div>
            <p style={{ margin: 0, fontSize: 14, color: '#0E1116', whiteSpace: 'pre-wrap' }}>{answer}</p>
          </div>

          {/* sources toggle */}
          {sources.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <button
                onClick={() => setShowSources(s => !s)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, color: '#5A5F68', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4, padding: 0 }}
              >
                {showSources ? '▾' : '▸'} {sources.length} source{sources.length !== 1 ? 's' : ''}
              </button>

              {showSources && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {sources.map((s, i) => (
                    <div key={s.id} style={{ borderRadius: 12, border: '1px solid #EDEBE5', overflow: 'hidden' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#F7F6F4' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#fff', background: '#8A8F98', borderRadius: 8, padding: '1px 6px' }}>#{i + 1}</span>
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#0E1116' }}>{s.document_name}</span>
                          <span style={{ fontSize: 10, color: '#8A8F98', background: '#EDEBE5', padding: '1px 6px', borderRadius: 6 }}>{s.doc_type}</span>
                        </div>
                        <span style={{ fontSize: 11, color: '#0A7F72', fontWeight: 700 }}>{(s.similarity * 100).toFixed(1)}%</span>
                      </div>
                      <pre style={{ margin: 0, padding: '8px 12px', fontSize: 11, color: '#5A5F68', whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: '#fff' }}>
                        {s.snippet}{s.snippet?.length >= 300 ? '…' : ''}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
