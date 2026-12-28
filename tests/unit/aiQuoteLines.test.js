import { describe, it, expect, vi, beforeEach } from 'vitest';

const calls = [];
let fail = false;
vi.mock('@/lib/apiFetch', () => ({
  apiFetch: async (url, { method }) => { calls.push(`${method} ${url}`); return { ok: !(fail && method === 'POST') }; },
}));
const { saveAiLines, lineAmount } = await import('@/lib/aiQuoteLines');

const run = () => saveAiLines({ quoteId: 'q', sectionId: 's', lines: [{ work_description: 'a' }], replaceIds: ['old'] });

describe('saving accepted AI lines', () => {
  beforeEach(() => { calls.length = 0; fail = false; });
  it('adds first, then removes the replaced lines', async () => {
    expect(await run()).toBe(null);
    expect(calls).toEqual(['POST /api/quotes/q/entries', 'DELETE /api/quotes/q/entries/old']);
  });
  it('keeps the old lines when a new one fails', async () => {
    fail = true;
    expect(await run()).toMatchObject({ ok: false });
    expect(calls).toHaveLength(1);
  });
  it('prices a line from quantity and unit price', () => {
    expect(lineAmount({ quantity: 2.5, unit_price: 1000 })).toBe(2500);
    expect(lineAmount({ flat_amount: 700 })).toBe(700);
  });
});
