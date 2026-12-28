import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/auditRetention', () => ({ anonymizeAuditTrail: vi.fn() }));
const { erasePersonalData } = await import('../../src/lib/erasePersonalData');

describe('account deletion and the AI log', () => {
  it('removes what was typed and answered, only for that user, and keeps the cost rows', async () => {
    const calls = [];
    const chain = table => {
      const steps = [];
      const query = new Proxy({}, {
        get: (_, key) => key === 'then'
          ? resolve => { calls.push({ table, steps }); resolve({ data: [], error: null }); }
          : (...args) => { steps.push([key, ...args]); return query; },
      });
      return query;
    };
    await erasePersonalData({ from: chain }, 'u1', null);
    expect(calls.filter(c => c.table === 'wa_ai_usage').map(c => c.steps)).toEqual([
      [['update', { prompt_text: null, response_text: null }], ['eq', 'user_id', 'u1']],
    ]);
  });
});
