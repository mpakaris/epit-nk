import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiFetch } from '@/lib/apiFetch';

const answer = (status, error) => vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error }), { status }));
const message = async () => (await (await apiFetch('/api/x', { method: 'POST', quiet: true })).json()).error;

describe('server failures shown by a screen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('never carries the database text to the screen', async () => {
    answer(500, 'null value in column "id" violates not-null constraint');
    expect(await message()).not.toContain('column');
  });
  it('translates the stock English refusals', async () => {
    for (const [status, text] of [[401, 'Unauthenticated'], [403, 'Forbidden'], [404, 'Not found']]) {
      answer(status, text);
      expect(await message()).not.toBe(text);
    }
  });
  it('leaves codes that screens read', async () => {
    answer(403, 'collective_deleted');
    expect(await message()).toBe('collective_deleted');
  });
  it('keeps our own sentences and refusals', async () => {
    answer(500, 'A szöveg túl hosszú.');
    expect(await message()).toBe('A szöveg túl hosszú.');
    answer(400, 'title is required');
    expect(await message()).toBe('title is required');
  });
});
