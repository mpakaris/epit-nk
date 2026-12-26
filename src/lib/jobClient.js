
import { apiFetch } from '@/lib/apiFetch';
// Saves a project card's name or closed state. The demo context provides its own updateJob instead.
export async function patchJob(group, fields) {
  const res = await apiFetch(`/api/jobs/${group.jobId}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
  }).catch(() => null);
  if (!res?.ok) {
    const { error } = (await res?.json().catch(() => null)) || {};
    throw new Error(error || '');
  }
}
