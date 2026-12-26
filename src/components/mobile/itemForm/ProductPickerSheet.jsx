'use client';

import { useTranslations } from 'next-intl';
import Sheet from '@/components/mobile/Sheet';
import useProductSearch from '@/hooks/useProductSearch';
import { LIMIT } from '@/lib/textLimits';
import ProductResultCard from './ProductResultCard';
import { FIELD } from './styles';

const chip = (on) => ({ height: 30, padding: '0 12px', border: 0, borderRadius: 15, fontSize: 12, fontWeight: 700, cursor: 'pointer', background: on ? '#0E1116' : '#F1F1F3', color: on ? '#fff' : '#5A5F68' });
const BAR = { height: 11, borderRadius: 6, background: '#EDEBE5' };
const THIN = { height: 9, borderRadius: 5, background: '#F1F1F3' };

/** Placeholder cards, shown while there are no results. */
function Skeletons() {
  return [0, 1, 2, 3, 4, 5].map(i => (
    <div key={i} style={{ display: 'flex', borderRadius: 16, overflow: 'hidden', background: '#fff', boxShadow: '0 2px 8px -3px rgba(0,0,0,0.1)', flexShrink: 0, animation: `shimmer 1.6s ease-in-out ${i * 0.12}s infinite` }}>
      <div style={{ width: 68, minHeight: 68, background: '#EDEBE5', flexShrink: 0 }} />
      <div style={{ flex: 1, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 7, justifyContent: 'center' }}>
        <div style={{ ...BAR, width: `${55 + (i * 7) % 30}%` }} />
        <div style={{ ...THIN, width: `${35 + (i * 11) % 25}%` }} />
      </div>
      <div style={{ width: 60, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 5, justifyContent: 'center', alignItems: 'flex-end' }}>
        <div style={{ ...BAR, width: 44 }} />
        <div style={{ ...THIN, width: 28 }} />
      </div>
    </div>
  ));
}

export default function ProductPickerSheet({ title, placeholder, emptyText, initialQuery, onPick, onClose, zIndex }) {
  const tc = useTranslations('common');
  const search = useProductSearch(initialQuery);
  const { query, results, sources, filters } = search;

  return (
    <Sheet title={title} onClose={onClose} height="92%" maxHeight="94svh" gap={12} zIndex={zIndex}>
      <style>{`@keyframes shimmer{0%{opacity:.45}60%{opacity:1}100%{opacity:.45}}`}</style>
      <div style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--m-sheet,#F5F5F5)', paddingBottom: 4, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ position: 'relative' }}>
          <input maxLength={LIMIT.search} autoFocus value={query} onChange={e => search.setQuery(e.target.value)} placeholder={placeholder}
            style={{ ...FIELD, fontSize: 15, paddingRight: query ? 48 : 16 }} />
          {query.length > 0 && (
            <button type="button" onClick={() => search.setQuery('')} aria-label={tc('delete')}
              style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', width: 32, height: 32, border: 0, borderRadius: 16, background: '#EDEBE5', color: '#5A5F68', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          )}
        </div>
        {sources.length >= 2 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" onClick={search.clearFilters} style={chip(filters.length === 0)}>{tc('all')}</button>
            {sources.map(s => (
              <button key={s.slug} type="button" onClick={() => search.toggleFilter(s.slug)} style={chip(filters.includes(s.slug))}>{s.name}</button>
            ))}
          </div>
        )}
      </div>

      {results.length === 0 && <Skeletons />}
      {!search.searching && query.length >= 2 && results.length === 0 && (
        <div style={{ fontSize: 13, color: '#8A8F97', flexShrink: 0, textAlign: 'center', padding: '8px 0' }}>{emptyText}</div>
      )}
      {!search.searching && search.visible.map(p => <ProductResultCard key={p.id} product={p} onPick={onPick} />)}
    </Sheet>
  );
}
