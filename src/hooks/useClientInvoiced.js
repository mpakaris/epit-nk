'use client';

import { useEffect, useState } from 'react';
import { fetchJson } from '@/lib/api';
import { useApp } from '@/context/AppContext';

/** Billed total for a client. null while loading and on failure, so a zero is always real. */
export default function useClientInvoiced(clientId) {
  const { activeCollectiveId } = useApp();
  const key = `${clientId}:${activeCollectiveId ?? ''}`;
  const [loaded, setLoaded] = useState({ key: null, total: null });

  useEffect(() => {
    if (!clientId) return;
    let stale = false;
    fetchJson(`/api/clients/${clientId}/invoiced`, { quiet: true })
      .then(d => { if (!stale) setLoaded({ key, total: d.total }); })
      .catch(() => {});
    return () => { stale = true; };
  }, [clientId, key]);

  return loaded.key === key ? loaded.total : null;
}
