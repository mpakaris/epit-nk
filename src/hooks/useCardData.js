'use client';

import { useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import useCachedJson from '@/hooks/useCachedJson';

const NONE = [];

/**
 * Pre-checks and jobs, which the context does not hold.
 */
export default function useCardData() {
  const { dataReady } = useApp();
  const enabled = dataReady !== false;
  const preChecks = useCachedJson('/api/pre-checks?all=1', { enabled });
  const jobs = useCachedJson('/api/jobs', { enabled });

  const reloadPreChecks = preChecks.reload;
  const reloadJobs = jobs.reload;
  const reload = useCallback(() => { reloadPreChecks(); reloadJobs(); }, [reloadPreChecks, reloadJobs]);

  return { preChecks: preChecks.data?.pre_checks || NONE, jobs: jobs.data?.jobs || NONE, reload };
}
