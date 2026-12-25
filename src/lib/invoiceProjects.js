import { normalizeHU } from '@/lib/utils';

/** Projects a quick invoice may be booked on, across all workspaces. The API stays the authority. */
export function invoiceTargets(projects, { collectives = [], tier } = {}) {
  const blocked = new Set(collectives.filter(c => c.status === 'frozen' || c.status === 'not_activated').map(c => c.collective_id));
  return (projects || []).filter(p =>
    !p.deleted_at && !p.done_at && !p.closed_at && p.status !== 'closed' && p.status !== 'expired' && !p.is_read_only
    && !blocked.has(p.collective_id)
    && (tier !== 'free' || p.is_seed || p.collective_id));
}

/** Most recently used first: the last quick invoice saved on it, otherwise the last change. */
export function byRecentUse(projects, used = {}) {
  const at = p => used[p.id] || Math.max(Date.parse(p.updated_at) || 0, Date.parse(p.created_at) || 0);
  return [...projects].sort((a, b) => at(b) - at(a));
}

export function matchesProject(project, clientName, query) {
  const text = normalizeHU(`${project.name || ''} ${clientName || ''}`);
  return normalizeHU(query.trim()).split(/\s+/).every(token => text.includes(token));
}
