import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const { rows } = vi.hoisted(() => {
  process.env.OPEN_AI_OCR_KEY = 'test';
  process.env.ELEVEN_LABS_SPEECH_TO_TEXT_API_KEY = 'test';
  return { rows: [] };
});
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: table => ({
      select: async () => ({ data: [] }),
      insert: async row => { if (table === 'wa_ai_usage') rows.push(row); return {}; },
    }),
  }),
}));

const { openaiChat, openaiEmbed, elevenLabsTranscribe } = await import('../../src/lib/aiService');
const { TOKEN_PRICES, tokenCost, tokenRates } = await import('../../src/lib/aiRates');
const { MODELS } = await import('../../src/lib/aiModels');

const fetchMock = vi.fn();
const reply = (body, status = 200) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
const answer = (text, usage) => ({ output: [{ type: 'message', content: [{ type: 'output_text', text }] }], usage });
beforeEach(() => { rows.length = 0; fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });

describe('prices', () => {
  it('has one for every model the app names', () => {
    for (const model of Object.values(MODELS)) {
      if (model !== MODELS.speech) expect(TOKEN_PRICES[model], model).toBeDefined();
    }
  });
  it('never borrows the price of another model', async () => {
    expect(await tokenRates('gpt-unknown')).toBeNull();
    expect((await tokenCost('gpt-unknown', { tokensIn: 100 })).costMicro).toBeNull();
  });
  it('charges cached and cache-write tokens at their own price', async () => {
    const usage = { tokensIn: 1_000_000, cached: 600_000, cacheWrite: 200_000, tokensOut: 100_000 };
    // 200k x $2 + 600k x $0.10 + 200k x $2.50 + 100k x $10, per million
    expect((await tokenCost('gpt-6.2-sol', usage)).costMicro).toBe(400_000 + 60_000 + 500_000 + 1_000_000);
  });
});

describe('every call is recorded', () => {
  it('records model, tokens and cost of an answer', async () => {
    reply(answer('ok', { input_tokens: 1000, output_tokens: 200 }));
    await openaiChat({ messages: [{ role: 'user', content: 'hi' }], userId: 'u', callType: 't', responseFormat: null });
    expect(rows).toMatchObject([{ model: MODELS.small, user_id: 'u', call_type: 't', tokens_in: 1000, tokens_out: 200, tokens_total: 1200, cost_usd_micro: 200 }]);
  });
  it('records a failed call, without cost', async () => {
    reply({ error: { message: 'model gone' } }, 404);
    await expect(openaiChat({ messages: [{ role: 'user', content: 'hi' }], userId: 'u', callType: 't' })).rejects.toThrow('model gone');
    expect(rows).toMatchObject([{ cost_usd_micro: 0, response_text: 'ERROR: model gone' }]);
  });
  it('keeps a cost of zero apart from an unknown one', async () => {
    reply({ data: [{ embedding: [1] }], usage: { prompt_tokens: 3 } });
    await openaiEmbed({ input: 'x', userId: 'u' });
    expect(rows[0].cost_usd_micro).toBe(0);
    expect(rows[0].tokens_total).toBe(3);
  });
  it('records a silent recording, which is billed, and sends the trade words as keyterms', async () => {
    reply({ text: '', audio_duration_secs: 60 });
    await expect(elevenLabsTranscribe({ audioBuffer: new ArrayBuffer(100), mimeType: 'audio/webm', userId: 'u' }))
      .rejects.toThrow('No speech');
    expect(fetchMock.mock.calls[0][1].body.getAll('keyterms').length).toBeGreaterThan(10);
    // one minute at $0.20 an hour, plus 20% for the keyterms
    expect(rows).toMatchObject([{ model: MODELS.speech, audio_seconds: 60, cost_usd_micro: 4000 }]);
  });
});

describe('request shape', () => {
  it('turns chat-style images and schemas into the Responses format', async () => {
    reply(answer('{}', {}));
    await openaiChat({
      messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,AA', detail: 'high' } }] }],
      responseFormat: { type: 'json_schema', json_schema: { name: 's', strict: true, schema: {} } },
      userId: 'u', callType: 't',
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.input[0].content[0]).toEqual({ type: 'input_image', image_url: 'data:image/png;base64,AA', detail: 'high' });
    expect(body.text.format).toMatchObject({ type: 'json_schema', name: 's', strict: true });
    expect(body.reasoning).toEqual({ effort: 'none' });
    expect(rows[0].prompt_text).not.toContain('base64');
  });
  it('mentions JSON in the input when the caller did not', async () => {
    reply(answer('{}', {}));
    await openaiChat({ messages: [{ role: 'system', content: 'Reply in JSON' }, { role: 'user', content: 'hi' }], userId: 'u', callType: 't' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).input.at(-1).content).toBe('Answer in JSON.');
  });
});

describe('no call goes around the service', () => {
  const files = dir => readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
  it('only aiService talks to the providers', () => {
    const direct = files('src')
      .filter(f => /\.jsx?$/.test(f) && !f.startsWith('src/lib/waAssistant') && f !== 'src/lib/aiService.js')
      .filter(f => /api\.openai\.com|api\.elevenlabs\.io/.test(readFileSync(f, 'utf8')));
    expect(direct).toEqual([]);
  });
});
