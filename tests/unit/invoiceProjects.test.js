import { describe, it, expect } from 'vitest';
import { invoiceTargets, byRecentUse, matchesProject } from '@/lib/invoiceProjects';

describe('quick invoice projects', () => {
  const projects = [
    { id: 'a', name: 'Tetőcsere', created_at: '2026-01-01' },
    { id: 'b', name: 'Festés', created_at: '2026-03-01', collective_id: 'ok' },
    { id: 'c', name: 'Lezárt', done_at: '2026-02-01' },
    { id: 'd', name: 'Befagyott', collective_id: 'ice' },
  ];
  const collectives = [{ collective_id: 'ice', status: 'frozen' }];

  it('leaves out finished projects and frozen collectives', () => {
    expect(invoiceTargets(projects, { collectives }).map(p => p.id)).toEqual(['a', 'b']);
  });
  it('keeps collective and starter projects on the free tier', () => {
    expect(invoiceTargets(projects, { collectives, tier: 'free' }).map(p => p.id)).toEqual(['b']);
  });
  it('puts the last used project first', () => {
    expect(byRecentUse(projects.slice(0, 2)).map(p => p.id)).toEqual(['b', 'a']);
    expect(byRecentUse(projects.slice(0, 2), { a: Date.parse('2026-04-01') }).map(p => p.id)).toEqual(['a', 'b']);
  });
  it('searches name and client without accents', () => {
    expect(matchesProject(projects[0], 'Nagy Anna', 'teto nagy')).toBe(true);
    expect(matchesProject(projects[0], 'Nagy Anna', 'festes')).toBe(false);
  });
});
