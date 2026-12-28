'use client';

import { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { apiFetch } from '@/lib/apiFetch';

/**
 * A detail screen that reads its document from the workspace lists: when the document is not in
 * them (a link opened from another workspace), switch to the workspace it belongs to.
 * Returns true while that is still being looked up, so "not found" waits for the answer.
 */
export function useDocumentWorkspace(type, id, listed) {
  const { dataReady, activeCollectiveId, setActiveContext } = useApp();
  const [settled, setSettled] = useState(null);
  // Once found or looked up, a later workspace change is the user's own: never switch back
  if (listed && settled !== id) setSettled(id);

  useEffect(() => {
    if (!dataReady || listed || settled === id) return;
    (async () => {
      const res = await apiFetch(`/api/${type}s/${id}`, { quiet: true }).catch(() => null);
      const doc = res?.ok ? (await res.json().catch(() => null))?.[type] : null;
      if (doc && (doc.collective_id || null) !== (activeCollectiveId || null)) await setActiveContext(doc.collective_id || null);
      setSettled(id);
    })();
  }, [dataReady, listed, id]); // eslint-disable-line react-hooks/exhaustive-deps

  return !listed && settled !== id;
}
