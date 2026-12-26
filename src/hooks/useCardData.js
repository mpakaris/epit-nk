'use client';

import { useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import useCachedJson from '@/hooks/useCachedJson';

const NONE = [];

/**
 * Pre-checks and jobs, which the context does not hold. Both routes answer for the
 * signed-in user, so while impersonating they would show the superadmin's own data: skip them.
 */
export default function useCardData() {
  const { impersonating, dataReady } = useApp();
  const enabled = !impersonating && dataReady !== false;
  const preChecks = useCachedJson('/api/pre-checks?all=1', { enabled });
  const jobs = useCachedJson('/api/jobs', { enabled });

  const reloadPreChecks = preChecks.reload;
  const reloadJobs = jobs.reload;
  const reload = useCallback(() => { reloadPreChecks(); reloadJobs(); }, [reloadPreChecks, reloadJobs]);

  return { preChecks: preChecks.data?.pre_checks || NONE, jobs: jobs.data?.jobs || NONE, reload };
}
