import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/mediaGate', () => ({ processMediaFile: async f => (f.type.startsWith('image/') ? { name: f.name, size: 500_000, type: 'image/webp' } : f) }));
const { prepareForRequest, MAX_REQUEST_BYTES } = await import('@/lib/preCheckUpload');

describe('a client\'s upload', () => {
  it('shrinks a large photo below the request limit', async () => {
    const { file } = await prepareForRequest({ name: 'a.jpg', size: 8_000_000, type: 'image/jpeg' });
    expect(file.size).toBeLessThan(MAX_REQUEST_BYTES);
  });
  it('refuses a video that is too large to send, with its name', async () => {
    const { file, error } = await prepareForRequest({ name: 'v.mp4', size: 9_000_000, type: 'video/mp4' });
    expect(file).toBeUndefined();
    expect(error).toContain('v.mp4');
  });
});
