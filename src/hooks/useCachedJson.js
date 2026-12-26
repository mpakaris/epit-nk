'use client';

import { useCallback, useEffect, useReducer } from 'react';
import { useApp } from '@/context/AppContext';
import { apiFetch } from '@/lib/apiFetch';

// Last answer per user and address. Memory only: gone on reload.
const cache = new Map();

/**
 * A GET that shows the last answer at once and refreshes it in the background,
 * so returning to a screen does not start empty. Keyed by the user: after a sign-out
 * without a reload, the next account never sees the previous one's data.
 * `data` is undefined until the first answer. `mutate` changes the kept copy.
 */
export default function useCachedJson(path, { enabled = true } = {}) {
  const { currentUser } = useApp();
  const key = enabled && currentUser?.id ? `${currentUser.id}:${path}` : null;
  const [, render] = useReducer(n => n + 1, 0);

  const reload = useCallback(() => {
    if (!key) return;
    apiFetch(path)
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (data) { cache.set(key, data); render(); } })
      .catch(() => {});
  }, [key, path]);

  useEffect(() => { reload(); }, [reload]);

  const mutate = useCallback((change) => {
    if (!key || !cache.has(key)) return;
    cache.set(key, change(cache.get(key)));
    render();
  }, [key]);

  return { data: key ? cache.get(key) : undefined, reload, mutate };
}
