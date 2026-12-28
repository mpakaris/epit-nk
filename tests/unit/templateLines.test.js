import { describe, it, expect } from 'vitest';
import { linesAreNamed, replaceTemplateLines } from '@/lib/templateLines';

const fake = insertError => {
  const calls = [];
  const from = () => ({
    select: () => ({ eq: async () => ({ data: [{ id: 'old' }] }) }),
    insert: async () => { calls.push('insert'); return { error: insertError }; },
    delete: () => ({ in: async (_, ids) => { calls.push(`delete ${ids}`); return {}; } }),
  });
  return { from, calls };
};

describe('saving template lines', () => {
  it('refuses a line without a name', () => {
    expect(linesAreNamed([{ name: 'a' }, { unit: 'db' }])).toBe(false);
  });
  it('keeps the old lines when the new ones cannot be saved', async () => {
    const db = fake({ message: 'bad' });
    expect(await replaceTemplateLines(db, 't', [{ name: 'a' }])).toBeTruthy();
    expect(db.calls).toEqual(['insert']);
  });
  it('removes only the old lines after saving', async () => {
    const db = fake(null);
    await replaceTemplateLines(db, 't', [{ name: 'a' }]);
    expect(db.calls).toEqual(['insert', 'delete old']);
  });
});
