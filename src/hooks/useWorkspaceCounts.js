'use client';

import { useApp } from '@/context/AppContext';
import { buildProjectGroups } from '@/lib/projectGroups';
import useCachedJson from '@/hooks/useCachedJson';

const openCount = (lists) => buildProjectGroups(lists).filter(g => !g.closed).length;

/**
 * Active projects per workspace, keyed by collective id ('personal' for none).
 * The context only holds the open workspace, so the others come from the combined route.
 * A workspace that is not known yet has no entry.
 */
export default function useWorkspaceCounts({ preChecks, jobs }) {
  const { surveys = [], quotes = [], projects = [], clients = [], collectives = [], activeCollectiveId, contextSwitching, dataReady } = useApp();
  const { data: all } = useCachedJson('/api/workspace/combined', { enabled: dataReady && collectives.length > 0 });

  const counts = {};
  for (const id of [null, ...collectives.map(c => c.collective_id)]) {
    const inWs = (d) => (id ? d.collective_id === id : !d.collective_id);
    const live = !contextSwitching && id === (activeCollectiveId || null);
    const source = live ? { surveys, quotes, projects } : id ? all?.shared : all?.personal;
    if (!source) continue;
    counts[id || 'personal'] = openCount({
      surveys: source.surveys.filter(inWs), quotes: source.quotes.filter(inWs), projects: source.projects.filter(inWs),
      preChecks: preChecks.filter(inWs), clients, jobs,
    });
  }
  return counts;
}
