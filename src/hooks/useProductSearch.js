'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/apiFetch';
import { productSources } from '@/lib/productLink';

/** Product search with shop filter. A late answer to an older query is ignored. */
export default function useProductSearch(initialQuery = '') {
  const [query, setQueryState] = useState(initialQuery);
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [sources, setSources] = useState([]);
  const [filters, setFilters] = useState([]);
  const latest = useRef(0);

  const run = async (text) => {
    const run_ = ++latest.current;
    setSearching(true);
    try {
      const res = await apiFetch(`/api/sablonok/product-search?q=${encodeURIComponent(text)}`);
      const products = (await res.json()).products || [];
      if (run_ !== latest.current) return;
      setResults(products);
      const found = productSources(products);
      if (found.length >= 2) setSources(found);
    } catch {}
    if (run_ === latest.current) setSearching(false);
  };

  const setQuery = (text) => {
    setQueryState(text);
    if (text.trim().length >= 2) { run(text.trim()); return; }
    latest.current++;
    setSearching(false);
    setResults([]); setSources([]); setFilters([]);
  };

  useEffect(() => { if (initialQuery.length >= 2) run(initialQuery); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleFilter = (slug) => setFilters(prev => (prev.includes(slug) ? prev.filter(x => x !== slug) : [...prev, slug]));
  const visible = filters.length ? results.filter(p => filters.includes(p.pricing_sources?.slug)) : results;

  return { query, setQuery, results, visible, searching, sources, filters, toggleFilter, clearFilters: () => setFilters([]) };
}
