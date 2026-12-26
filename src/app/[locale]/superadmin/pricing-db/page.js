'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import {
  ArrowLeft, Database, Play, RefreshCw, Package, Search,
  CheckCircle2, XCircle, Loader2, Sparkles, FlaskConical, BookOpen,
} from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

const SOURCES = [
  { slug: 'epitoanyag', name: 'Építőanyag.hu' },
  { slug: 'bauhaus',    name: 'Bauhaus.hu' },
  { slug: 'praktiker',  name: 'Praktiker.hu' },
  { slug: 'kezertuzep', name: 'Kézér Tüzép' },
  { slug: 'ujhaz',          name: 'újHÁZ Centrum' },
  { slug: 'marteam',        name: 'Már-Team Tüzép' },
  { slug: 'gepesz',         name: 'Gépész Webáruház' },
  { slug: 'aversepitoanyag', name: 'Avers Építőanyag' },
];

const CATEGORIES = [
  { slug: '', name: 'All' },
  { slug: 'alapanyag', name: 'Cement / Mortar' },
  { slug: 'falazoanyag', name: 'Masonry' },
  { slug: 'szigeteles', name: 'Insulation' },
  { slug: 'gipszkarton', name: 'Drywall' },
  { slug: 'burkolat', name: 'Tiles / Flooring' },
  { slug: 'faanyag', name: 'Timber' },
  { slug: 'acel', name: 'Steel' },
  { slug: 'omlesztett', name: 'Bulk (Aggregates)' },
  { slug: 'festek', name: 'Paint' },
  { slug: 'vakolat', name: 'Plaster / Render' },
  { slug: 'ragaszto', name: 'Adhesive' },
  { slug: 'vizszereles', name: 'Plumbing' },
  { slug: 'villany', name: 'Electrical' },
  { slug: 'ereszcsatorna', name: 'Gutters' },
  { slug: 'tetofedes', name: 'Roofing' },
  { slug: 'egyeb', name: 'Other' },
];

function formatHUF(n) {
  if (!n) return '—';
  return n.toLocaleString('hu-HU') + ' Ft';
}

function formatRelativeTime(iso) {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString('en-GB');
}

function RelativeTime({ iso }) {
  return <span>{formatRelativeTime(iso)}</span>;
}

function ProductCard({ product }) {
  const src = product.pricing_sources;
  return (
    <a
      href={product.product_url}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        background: '#fff', borderRadius: 16, border: '1px solid #EDEBE5',
        overflow: 'hidden', display: 'flex', flexDirection: 'column',
        textDecoration: 'none', color: 'inherit', cursor: 'pointer',
        transition: 'box-shadow 0.15s, border-color 0.15s',
      }}
      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.10)'; e.currentTarget.style.borderColor = '#C8C5BF'; }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.borderColor = '#EDEBE5'; }}
    >
      <div style={{
        height: 148, background: '#F5F5F5',
        display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
      }}>
        {product.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image_url}
            alt={product.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={e => { e.target.style.display = 'none'; }}
          />
        ) : (
          <Package size={36} color="#C0BDBA" />
        )}
      </div>
      <div style={{ padding: '10px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
          <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#5A5F68' }}>
            {src?.name || src?.slug || '—'}
          </span>
          {product.in_stock === true && (
            <span style={{ fontSize: 10, fontWeight: 700, color: '#0A7F72', background: '#E6F4F2', padding: '1px 6px', borderRadius: 8, whiteSpace: 'nowrap' }}>In stock</span>
          )}
          {product.in_stock === false && (
            <span style={{ fontSize: 10, fontWeight: 700, color: '#B8456B', background: '#FAE9EF', padding: '1px 6px', borderRadius: 8, whiteSpace: 'nowrap' }}>Order</span>
          )}
        </div>

        <p style={{ fontSize: 12, fontWeight: 600, color: '#0E1116', lineHeight: 1.4, margin: 0, flex: 1 }}>
          {product.name}
        </p>

        {product.brand && (
          <p style={{ fontSize: 11, color: '#5A5F68', margin: 0 }}>{product.brand}</p>
        )}

        <div style={{ marginTop: 4 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: '#0E1116' }}>
            {formatHUF(product.price_brutto)}
          </span>
          <span style={{ fontSize: 11, color: '#5A5F68', marginLeft: 3 }}>
            / {product.price_unit}
          </span>
        </div>
        {product.price_netto && (
          <p style={{ fontSize: 10, color: '#8A8F98', margin: 0 }}>
            Nettó: {formatHUF(product.price_netto)}
          </p>
        )}

        <span style={{ fontSize: 10, color: '#8A8F98', background: '#F0F0F2', padding: '1px 6px', borderRadius: 6, alignSelf: 'flex-start', marginTop: 4 }}>
          {product.category}
        </span>
      </div>
    </a>
  );
}

export default function PricingDbPage() {
  const { isSuperAdmin, loading: appLoading } = useApp();

  const [selectedSource, setSelectedSource] = useState('epitoanyag');
  const [maxProducts, setMaxProducts] = useState(40);
  const [scraping, setScraping] = useState(false);
  const [scrapeResult, setScrapeResult] = useState(null);
  const [enriching, setEnriching] = useState(false);
  const [enrichResult, setEnrichResult] = useState(null);
  const [runs, setRuns] = useState([]);
  const [runsLoading, setRunsLoading] = useState(true);

  const [products, setProducts] = useState([]);
  const [total, setTotal] = useState(0);
  const [productsPage, setProductsPage] = useState(1);
  const [productsLoading, setProductsLoading] = useState(true);
  const [searchQ, setSearchQ] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterSource, setFilterSource] = useState('');
  const [filterInStock, setFilterInStock] = useState(false);

  const [bomQuery, setBomQuery] = useState('');
  const [bomLoading, setBomLoading] = useState(false);
  const [bomResult, setBomResult] = useState(null);
  const [bomError, setBomError] = useState(null);

  // These do NOT set loading=true synchronously — loading starts as true
  // and is only cleared after await, so useEffect calls are safe.
  const fetchRuns = useCallback(async () => {
    try {
      const res = await apiFetch('/api/pricing/runs');
      const data = await res.json();
      if (res.ok) setRuns(data.runs || []);
    } finally {
      setRunsLoading(false);
    }
  }, []);

  const fetchProducts = useCallback(async (page = 1) => {
    try {
      const params = new URLSearchParams({ page, limit: 24 });
      if (filterCategory) params.set('category', filterCategory);
      if (filterSource) params.set('source', filterSource);
      if (filterInStock) params.set('in_stock', 'true');
      if (searchQ.trim()) params.set('q', searchQ.trim());
      const res = await apiFetch(`/api/pricing/products?${params}`);
      const data = await res.json();
      if (res.ok) {
        setProducts(data.products || []);
        setTotal(data.total || 0);
        setProductsPage(page);
      }
    } finally {
      setProductsLoading(false);
    }
  }, [filterCategory, filterSource, filterInStock, searchQ]);

  // Refresh helpers called from event handlers (not effects)
  const refreshRuns = useCallback(async () => {
    setRunsLoading(true);
    return fetchRuns();
  }, [fetchRuns]);

  const refreshProducts = useCallback(async (page = 1) => {
    setProductsLoading(true);
    return fetchProducts(page);
  }, [fetchProducts]);

  useEffect(() => {
    if (!appLoading && isSuperAdmin) {
      fetchRuns();
      fetchProducts(1);
    }
  }, [appLoading, isSuperAdmin, fetchRuns, fetchProducts]);

  const handleScrape = async () => {
    setScraping(true);
    setScrapeResult(null);
    try {
      const res = await apiFetch('/api/pricing/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: selectedSource, maxProducts, maxPages: 3, embed: true }),
      });
      const data = await res.json();
      setScrapeResult(data);
      if (res.ok) {
        await refreshRuns();
        await refreshProducts(1);
      }
    } catch (err) {
      setScrapeResult({ error: err.message });
    } finally {
      setScraping(false);
    }
  };

  const handleEnrich = async () => {
    setEnriching(true);
    setEnrichResult(null);
    try {
      const res = await apiFetch('/api/pricing/enrich', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: selectedSource, limit: 10 }),
      });
      const data = await res.json();
      setEnrichResult(data);
      if (res.ok) await refreshProducts(1);
    } catch (err) {
      setEnrichResult({ error: err.message });
    } finally {
      setEnriching(false);
    }
  };

  const handleBomQuery = async () => {
    if (!bomQuery.trim()) return;
    setBomLoading(true);
    setBomResult(null);
    setBomError(null);
    try {
      const res = await apiFetch('/api/pricing/bom-poc', { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: bomQuery }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');
      setBomResult(data);
    } catch (err) {
      setBomError(err.message);
    } finally {
      setBomLoading(false);
    }
  };

  if (appLoading) return null;
  if (!isSuperAdmin) return (
    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--danger)' }}>Access Denied</div>
  );

  return (
    <div style={{ padding: '0 1.25rem 2rem', maxWidth: 1200 }}>
      <div style={{ padding: '0.85rem 0 0.5rem' }}>
        <Link href="/superadmin" style={{
          display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
          color: 'var(--text-secondary)', fontSize: '0.825rem', fontWeight: 600, textDecoration: 'none',
        }}>
          <ArrowLeft size={15} /> Superadmin
        </Link>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0.5rem 0 1.5rem' }}>
        <div style={{ width: 44, height: 44, borderRadius: 14, background: '#1F2A3C', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Database size={22} color="#fff" />
        </div>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, lineHeight: 1.2 }}>Material Pricing DB</h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
            Construction material prices — scrape, search, and AI BOM PoC
          </p>
        </div>
      </div>

      {/* ── SCRAPE PANEL ── */}
      <section style={{ background: '#fff', borderRadius: 20, border: '1px solid #EDEBE5', padding: '20px 24px', marginBottom: 24 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 16px' }}>Run Scrape</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68', display: 'block', marginBottom: 4 }}>Source</label>
            <select
              value={selectedSource}
              onChange={e => setSelectedSource(e.target.value)}
              style={{ height: 40, padding: '0 12px', borderRadius: 12, border: '1px solid #E0DDD8', fontSize: 14, background: '#fff' }}
            >
              {SOURCES.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#5A5F68', display: 'block', marginBottom: 4 }}>Max products</label>
            <select
              value={maxProducts}
              onChange={e => setMaxProducts(Number(e.target.value))}
              style={{ height: 40, padding: '0 12px', borderRadius: 12, border: '1px solid #E0DDD8', fontSize: 14, background: '#fff' }}
            >
              <option value={40}>40 (~1 page)</option>
              <option value={80}>80 (~2 pages)</option>
              <option value={120}>120 (~3 pages)</option>
              <option value={200}>200 (~5 pages)</option>
            </select>
          </div>
          <button
            onClick={handleScrape}
            disabled={scraping || enriching}
            style={{
              height: 40, padding: '0 20px', borderRadius: 20, border: 'none',
              background: scraping ? '#8A8F98' : '#1F2A3C', color: '#fff',
              fontSize: 14, fontWeight: 700, cursor: (scraping || enriching) ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', gap: 8,
            }}
          >
            {scraping ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Play size={15} />}
            {scraping ? 'Scraping...' : 'Start scrape'}
          </button>
          <button
            onClick={handleEnrich}
            disabled={scraping || enriching}
            title="Fetch individual product pages for 10 products missing images/SKU (7s each)"
            style={{
              height: 40, padding: '0 16px', borderRadius: 20, border: '1px solid #E0DDD8',
              background: enriching ? '#8A8F98' : '#fff', color: enriching ? '#fff' : '#0E1116',
              fontSize: 14, fontWeight: 600, cursor: (scraping || enriching) ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            {enriching ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={14} />}
            {enriching ? 'Enriching... (~70s)' : 'Enrich 10'}
          </button>
        </div>

        {enrichResult && (
          <div style={{
            marginTop: 12, padding: '10px 16px', borderRadius: 12,
            background: enrichResult.error ? '#FFF2F4' : '#F0F8FF',
            border: `1px solid ${enrichResult.error ? '#F5C6CC' : '#B0D4F0'}`,
            fontSize: 13,
          }}>
            {enrichResult.error
              ? <span style={{ color: '#B8456B' }}>Error: {enrichResult.error}</span>
              : <span>
                  Enrich complete — <strong>{enrichResult.enriched}</strong> products updated
                  {enrichResult.errors > 0 && `, ${enrichResult.errors} errors`}
                  {` (${enrichResult.processed} processed)`}
                </span>
            }
          </div>
        )}

        {scrapeResult && (
          <div style={{
            marginTop: 16, padding: '12px 16px', borderRadius: 12,
            background: scrapeResult.error ? '#FFF2F4' : '#E9F7F4',
            border: `1px solid ${scrapeResult.error ? '#F5C6CC' : '#B2E0D8'}`,
          }}>
            {scrapeResult.error ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#B8456B' }}>
                <XCircle size={16} />
                <span style={{ fontSize: 13, fontWeight: 600 }}>{scrapeResult.error}</span>
              </div>
            ) : (
              <div>
                {(scrapeResult.results || []).map((r, i) => (
                  <div key={i} style={{ display: 'flex', gap: 16, fontSize: 13 }}>
                    <span style={{ color: '#0A7F72', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <CheckCircle2 size={14} /> {r.slug}
                    </span>
                    <span>Scraped: <strong>{r.scraped}</strong></span>
                    <span style={{ color: '#0A7F72' }}>New: <strong>{r.new}</strong></span>
                    <span style={{ color: '#6D3FD1' }}>Updated: <strong>{r.updated}</strong></span>
                    {r.errors > 0 && <span style={{ color: '#B8456B' }}>Errors: <strong>{r.errors}</strong></span>}
                  </div>
                ))}
                {scrapeResult.embed && (
                  <div style={{ fontSize: 12, color: '#5A5F68', marginTop: 4 }}>
                    Embeddings: {scrapeResult.embed.embedded ?? '—'} products vectorized
                    {scrapeResult.embed.error && ` (error: ${scrapeResult.embed.error})`}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Run history */}
        <div style={{ marginTop: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h3 style={{ fontSize: 12, fontWeight: 700, margin: 0, color: '#5A5F68', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Run History
            </h3>
            <button
              onClick={refreshRuns}
              disabled={runsLoading}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#5A5F68', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}
            >
              <RefreshCw size={12} style={runsLoading ? { animation: 'spin 1s linear infinite' } : {}} />
              Refresh
            </button>
          </div>
          {!runs.length ? (
            <p style={{ fontSize: 13, color: '#8A8F98', margin: 0 }}>No scrape runs yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {runs.map(run => (
                <div key={run.id} style={{
                  display: 'grid', gridTemplateColumns: '160px 90px 60px 60px 60px 60px auto',
                  gap: 8, padding: '8px 0', borderTop: '1px solid #F0EDE8',
                  alignItems: 'center', fontSize: 12,
                }}>
                  <span style={{ color: '#5A5F68' }}>
                    {run.pricing_sources?.name || run.pricing_sources?.slug || '—'}
                  </span>
                  <span style={{ fontWeight: 700, color: run.status === 'completed' ? '#0A7F72' : run.status === 'failed' ? '#B8456B' : '#d97706' }}>
                    {run.status}
                  </span>
                  <span>📦 {run.products_scraped}</span>
                  <span style={{ color: '#0A7F72' }}>+{run.products_new}</span>
                  <span style={{ color: '#6D3FD1' }}>↻{run.products_updated}</span>
                  {run.products_errors > 0 && <span style={{ color: '#B8456B' }}>✗{run.products_errors}</span>}
                  <span style={{ color: '#8A8F98', gridColumn: run.products_errors > 0 ? 'auto' : '7' }}>
                    <RelativeTime iso={run.started_at} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── PRODUCT BROWSER ── */}
      <section style={{ background: '#fff', borderRadius: 20, border: '1px solid #EDEBE5', padding: '20px 24px', marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>
            Products <span style={{ color: '#8A8F98', fontWeight: 400, fontSize: 13 }}>({total.toLocaleString('hu-HU')})</span>
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#8A8F98' }} />
              <input maxLength={LIMIT.search}
                type="text"
                placeholder="Search products..."
                value={searchQ}
                onChange={e => setSearchQ(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && refreshProducts(1)}
                style={{ height: 36, padding: '0 12px 0 30px', borderRadius: 18, border: '1px solid #E0DDD8', fontSize: 13, width: 190, outline: 'none' }}
              />
            </div>
            <select
              value={filterSource}
              onChange={e => { setFilterSource(e.target.value); setTimeout(() => refreshProducts(1), 0); }}
              style={{ height: 36, padding: '0 10px', borderRadius: 18, border: '1px solid #E0DDD8', fontSize: 13 }}
            >
              <option value="">All sources</option>
              {SOURCES.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}
            </select>
            <select
              value={filterCategory}
              onChange={e => { setFilterCategory(e.target.value); setTimeout(() => refreshProducts(1), 0); }}
              style={{ height: 36, padding: '0 10px', borderRadius: 18, border: '1px solid #E0DDD8', fontSize: 13 }}
            >
              {CATEGORIES.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={filterInStock}
                onChange={e => { setFilterInStock(e.target.checked); setTimeout(() => refreshProducts(1), 0); }}
              />
              In stock only
            </label>
            <button
              onClick={() => refreshProducts(1)}
              style={{ height: 36, padding: '0 14px', borderRadius: 18, border: '1px solid #E0DDD8', background: '#fff', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
            >
              <RefreshCw size={12} style={productsLoading ? { animation: 'spin 1s linear infinite' } : {}} />
              Refresh
            </button>
          </div>
        </div>

        {productsLoading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#8A8F98' }}>
            <Loader2 size={24} style={{ animation: 'spin 1s linear infinite' }} />
          </div>
        ) : !products.length ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#8A8F98' }}>
            <Package size={40} style={{ marginBottom: 8, opacity: 0.4 }} />
            <p style={{ margin: 0, fontSize: 14 }}>No products yet — run a scrape first.</p>
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 14 }}>
              {products.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
            {total > 24 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 20 }}>
                {productsPage > 1 && (
                  <button onClick={() => refreshProducts(productsPage - 1)} style={{ height: 36, padding: '0 16px', borderRadius: 18, border: '1px solid #E0DDD8', background: '#fff', fontSize: 13, cursor: 'pointer' }}>
                    ← Prev
                  </button>
                )}
                <span style={{ lineHeight: '36px', fontSize: 13, color: '#5A5F68' }}>
                  Page {productsPage} / {Math.ceil(total / 24)}
                </span>
                {productsPage < Math.ceil(total / 24) && (
                  <button onClick={() => refreshProducts(productsPage + 1)} style={{ height: 36, padding: '0 16px', borderRadius: 18, border: '1px solid #E0DDD8', background: '#fff', fontSize: 13, cursor: 'pointer' }}>
                    Next →
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* ── AI BOM PoC ── */}
      <section style={{ background: '#fff', borderRadius: 20, border: '1px solid #EDEBE5', padding: '20px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Sparkles size={16} color="#6D3FD1" />
          <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>AI BOM PoC</h2>
          <span style={{ fontSize: 11, color: '#8A8F98', background: '#F0EDE8', padding: '2px 8px', borderRadius: 8, fontWeight: 600 }}>GPT-4o</span>
        </div>
        <p style={{ fontSize: 13, color: '#5A5F68', margin: '0 0 14px' }}>
          Describe a construction task in Hungarian — GPT decomposes into a bill of materials and matches products from the DB.
        </p>
        <div style={{ display: 'flex', gap: 8 }}>
          <input maxLength={LIMIT.search}
            type="text"
            placeholder="e.g. Gipszkartonozok egy 25m2-es falat mindkét oldalán"
            value={bomQuery}
            onChange={e => setBomQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleBomQuery()}
            style={{ flex: 1, height: 42, padding: '0 16px', borderRadius: 21, border: '1px solid #E0DDD8', fontSize: 14, outline: 'none' }}
          />
          <button
            onClick={handleBomQuery}
            disabled={bomLoading || !bomQuery.trim()}
            style={{
              height: 42, padding: '0 20px', borderRadius: 21, border: 'none',
              background: bomLoading || !bomQuery.trim() ? '#E0DDD8' : '#6D3FD1',
              color: '#fff', fontSize: 14, fontWeight: 700,
              cursor: bomLoading || !bomQuery.trim() ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', gap: 8,
            }}
          >
            {bomLoading ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={15} />}
            {bomLoading ? 'Analysing...' : 'Analyse'}
          </button>
        </div>

        {bomError && (
          <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 12, background: '#FFF2F4', color: '#B8456B', fontSize: 13 }}>
            {bomError}
          </div>
        )}

        {bomResult && (
          <div style={{ marginTop: 16 }}>
            {(bomResult.items || []).map((item, i) => (
              <div key={i} style={{
                padding: '12px 0', borderTop: '1px solid #EDEBE5',
                display: 'grid', gridTemplateColumns: '1fr auto', gap: 12, alignItems: 'start',
              }}>
                <div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                    <span style={{ fontSize: 14, fontWeight: 700 }}>{item.material}</span>
                    <span style={{ fontSize: 13, color: '#5A5F68' }}>{item.qty} {item.unit}</span>
                  </div>
                  {item.basis && (
                    <p style={{ fontSize: 11, color: '#8A8F98', margin: '2px 0 0' }}>{item.basis}</p>
                  )}
                  {item.matches?.length > 0 && (
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {item.matches.slice(0, 2).map((m, j) => (
                        <div key={j} style={{ display: 'flex', gap: 10, fontSize: 12, alignItems: 'center', padding: '5px 10px', background: '#F7F6F4', borderRadius: 8 }}>
                          <span style={{ color: '#5A5F68', minWidth: 100 }}>{m.source_name}</span>
                          <span style={{ fontWeight: 700 }}>{formatHUF(m.price_brutto)}</span>
                          <span style={{ color: '#8A8F98' }}>/ {m.price_unit}</span>
                          {m.in_stock && <span style={{ color: '#0A7F72', marginLeft: 'auto' }}>✓ In stock</span>}
                        </div>
                      ))}
                    </div>
                  )}
                  {(!item.matches || !item.matches.length) && (
                    <p style={{ fontSize: 11, color: '#8A8F98', margin: '4px 0 0' }}>
                      No DB match — scrape more data first
                    </p>
                  )}
                </div>
                <div style={{ textAlign: 'right' }}>
                  {item.line_total ? (
                    <span style={{ fontSize: 14, fontWeight: 700 }}>{formatHUF(item.line_total)}</span>
                  ) : (
                    <span style={{ fontSize: 13, color: '#8A8F98' }}>—</span>
                  )}
                </div>
              </div>
            ))}
            {bomResult.total_estimate ? (
              <div style={{ marginTop: 12, padding: '12px 0', borderTop: '2px solid #0E1116', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>Estimated total</span>
                <span style={{ fontSize: 18, fontWeight: 700 }}>{formatHUF(bomResult.total_estimate)}</span>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* ── KNOWLEDGE BASE RAG ── */}
      <KnowledgeBasePanel />

      {/* ── URL PROBE ── */}
      <ProbePanel />

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

function KnowledgeBasePanel() {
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

function ProbePanel() {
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
