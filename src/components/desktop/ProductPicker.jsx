'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Package, Search, X } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

export const huf = (n) => Math.round(Number(n)).toLocaleString('hu-HU');

export function ProductThumb({ url, size = 40 }) {
  return (
    <span className="dk-thumb" style={{ width: size, height: size }}>
      {url
        ? <img src={url} alt="" /> // eslint-disable-line @next/next/no-img-element
        : <Package size={18} aria-hidden="true" />}
    </span>
  );
}

/**
 * Search the price database and link a product to an item. Inline, so it works
 * inside a Modal. `linked` is { name, image } or null.
 */
export default function ProductPicker({ linked, initialQuery, onPick, onClear }) {
  const t = useTranslations('mobilePods');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const latest = useRef('');

  const search = async (value) => {
    setQuery(value);
    const q = value.trim();
    latest.current = q;
    if (q.length < 2) { setResults([]); setSearching(false); return; }
    setSearching(true);
    try {
      const res = await apiFetch(`/api/sablonok/product-search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (latest.current === q) setResults(data.products || []);
    } catch {
      if (latest.current === q) setResults([]);
    } finally {
      if (latest.current === q) setSearching(false);
    }
  };

  const start = () => { setOpen(true); search((initialQuery || '').trim()); };

  if (!open) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {linked?.name && (
          <>
            <ProductThumb url={linked.image} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{linked.name}</span>
            <button type="button" className="dk-btn dk-btn-l" style={{ width: 44, padding: 0, justifyContent: 'center' }} onClick={onClear} aria-label={t('productUnlink')}>
              <X size={16} aria-hidden="true" />
            </button>
          </>
        )}
        <button type="button" className="dk-btn dk-btn-l" onClick={start}>
          <Search size={15} aria-hidden="true" /> {t('itemProductPickerTitle')}
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <input maxLength={LIMIT.search} className="dk-input" autoFocus value={query} onChange={e => search(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
          placeholder={t('itemProductPickerPlaceholder')} aria-label={t('itemProductPickerTitle')} style={{ flex: 1, minWidth: 0 }} />
        <button type="button" className="dk-btn dk-btn-l" style={{ width: 44, padding: 0, justifyContent: 'center' }} onClick={() => setOpen(false)} aria-label={t('closeLabel')}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {!searching && query.trim().length >= 2 && results.length === 0 && <span className="dk-m">{t('itemProductPickerEmpty')}</span>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
        {results.map(p => (
          <button key={p.id} type="button" className="dk-note" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            onClick={() => { onPick(p); setOpen(false); }}>
            <ProductThumb url={p.image_url} />
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <b style={{ fontSize: 13 }}>{p.name}</b>
              {p.price_brutto != null && <span className="dk-m">{huf(p.price_brutto)} Ft/{p.price_unit}</span>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
