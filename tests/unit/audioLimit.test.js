import { describe, it, expect, vi } from 'vitest';

vi.hoisted(() => { process.env.ELEVEN_LABS_SPEECH_TO_TEXT_API_KEY = 'test'; });
vi.mock('@/lib/supabase/admin', () => {
  const query = new Proxy({}, { get: (_, key) => key === 'then'
    ? resolve => resolve({ data: null, error: null }) : () => query });
  return { createAdminClient: () => ({ from: () => query }) };
});

const { elevenLabsTranscribe } = await import('../../src/lib/aiService');

const transcribe = body => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ text: 'fal festése', ...body }))));
  return elevenLabsTranscribe({ audioBuffer: new ArrayBuffer(2000), mimeType: 'audio/webm', userId: 'u' });
};

describe('dictation length', () => {
  it('throws away the transcript of a recording over the limit', async () => {
    await expect(transcribe({ audio_duration_secs: 200 })).rejects.toThrow('Recording too long');
    await expect(transcribe({ words: [{ end: 120 }] })).rejects.toThrow('Recording too long');
  });
  it('keeps a recording within the limit', async () => {
    expect((await transcribe({ audio_duration_secs: 90.4 })).transcript).toBe('fal festése');
  });
});
