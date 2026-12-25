import { describe, it, expect } from 'vitest';
import { buildProjectGroups } from '@/lib/projectGroups';

const doc = (id, extra) => ({ id, is_seed: true, job_id: `job-${id}`, created_at: '2026-01-01', ...extra });

describe('sample card', () => {
  const docs = { surveys: [doc('s')], projects: [doc('p', { name: 'Első projektem' })] };

  it('can take a client on every job behind it, but has no single job to rename or close', () => {
    const [group, ...rest] = buildProjectGroups(docs);
    expect(rest).toHaveLength(0);
    expect(group.jobId).toBeNull();
    expect(group.clientJobIds.sort()).toEqual(['job-p', 'job-s']);
  });

  it('shows the client once chosen', () => {
    const client = { id: 'c', name: 'Anna' };
    const [group] = buildProjectGroups({ ...docs, clients: [client], jobs: [{ id: 'job-s', client_id: 'c' }] });
    expect(group.clientName).toBe('Anna');
  });
});
