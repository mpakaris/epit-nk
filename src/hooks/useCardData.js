'use client';

import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { apiFetch } from '@/lib/apiFetch';

/**
 * Pre-checks and jobs, which the context does not hold. Both routes answer for the
 * signed-in user, so while impersonating they would show the superadmin's own data: skip them.
 */
export default function useCardData() {
  const { isDemoMode, impersonating, dataReady, jobs: demoJobs } = useApp();
  const [preChecks, setPreChecks] = useState([]);
  const [jobs, setJobs] = useState([]);

  const reload = useCallback(() => {
    if (isDemoMode || impersonating) return;
    apiFetch('/api/pre-checks?all=1').then(r => (r.ok ? r.json() : null)).then(d => d && setPreChecks(d.pre_checks || [])).catch(() => {});
    apiFetch('/api/jobs').then(r => (r.ok ? r.json() : null)).then(d => d && setJobs(d.jobs || [])).catch(() => {});
  }, [isDemoMode, impersonating]);

  useEffect(() => { if (dataReady !== false) reload(); }, [dataReady, reload]);

  return { preChecks, jobs: demoJobs || jobs, reload };
}
