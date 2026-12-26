import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SETTLE_DELAY, dismissUploadStatus, getUploadPhase, trackUpload, trackUploadIf } from '../../src/lib/uploadStatus';

const settle = () => vi.advanceTimersByTimeAsync(SETTLE_DELAY);

describe('uploadStatus', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(async () => { await settle(); dismissUploadStatus(); vi.useRealTimers(); });

  it('shows uploading, then done after the last file', async () => {
    let finish;
    const running = trackUpload(() => new Promise(resolve => { finish = resolve; }));
    expect(getUploadPhase()).toBe('uploading');
    await trackUpload(async () => 'second');
    await settle();
    expect(getUploadPhase()).toBe('uploading');
    finish();
    await running;
    await settle();
    expect(getUploadPhase()).toBe('done');
  });

  it('does not claim success after a thrown error or a refused response', async () => {
    await expect(trackUpload(async () => { throw new Error('no'); })).rejects.toThrow('no');
    await settle();
    expect(getUploadPhase()).toBe('idle');
    await trackUpload(async () => ({ ok: false }));
    await settle();
    expect(getUploadPhase()).toBe('idle');
  });

  it('stays hidden for a save without files', async () => {
    await trackUploadIf(false, async () => {});
    expect(getUploadPhase()).toBe('idle');
  });
});
