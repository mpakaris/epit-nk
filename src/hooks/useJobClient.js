'use client';

import { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { apiFetch } from '@/lib/apiFetch';

/**
 * The client of the project a document belongs to, or null. When there is one,
 * documents only show it: it is changed from the project card's menu.
 */
export default function useJobClient(jobId) {
  const { jobs: demoJobs, isDemoMode } = useApp();
  const [jobs, setJobs] = useState([]);

  useEffect(() => {
    if (isDemoMode || !jobId) return;
    let stale = false;
    apiFetch('/api/jobs').then(r => (r.ok ? r.json() : null)).then(d => { if (d && !stale) setJobs(d.jobs || []); }).catch(() => {});
    return () => { stale = true; };
  }, [jobId, isDemoMode]);

  return (jobId && (demoJobs || jobs).find(j => j.id === jobId)?.client) || null;
}
