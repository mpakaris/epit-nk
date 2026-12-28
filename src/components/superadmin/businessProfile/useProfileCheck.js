'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchJson } from '@/lib/api';

const API = '/api/superadmin/business-profile';
const EMPTY = { result: null, location: '', savedAt: null, error: null, busy: false };

// The id lives in the address, so a reload shows the same result without a new search
const remember = (id) => window.history.replaceState(null, '', id ? `?check=${id}` : window.location.pathname);

/** Runs a check or opens a saved one, and keeps the last search for picking a candidate. */
export default function useProfileCheck() {
  const [state, setState] = useState(EMPTY);
  const last = useRef(null);

  const open = useCallback(async (id) => {
    setState({ ...EMPTY, busy: true });
    try {
      const { input, result, createdAt } = await fetchJson(`${API}/${id}`, { quiet: true });
      last.current = input;
      remember(id);
      setState({ ...EMPTY, result: { ...result, savedId: id }, location: input.location, savedAt: createdAt });
    } catch (err) {
      remember(null);
      setState({ ...EMPTY, error: err.message || 'Could not load.' });
    }
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('check');
    if (id) queueMicrotask(() => open(id));
  }, [open]);

  const run = async (body) => {
    setState({ ...EMPTY, busy: true });
    try {
      const result = await fetchJson(API, { method: 'POST', body, quiet: true });
      remember(result.savedId);
      setState({ ...EMPTY, result, location: body.location });
    } catch (err) {
      setState({ ...EMPTY, error: err.message || 'The check failed.' });
    }
  };

  return {
    ...state,
    open,
    clear: () => { remember(null); setState(EMPTY); },
    search: (values) => { last.current = values; return run(values); },
    pick: (placeId) => run({ ...last.current, placeId }),
  };
}
