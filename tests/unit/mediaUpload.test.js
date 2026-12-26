import { describe, it, expect } from 'vitest';
import { fileType, uploadBlock } from '../../src/lib/mediaUpload';
import { getMediaLimits } from '../../src/lib/subscriptionLimits';

const admin = { from: () => ({ select: () => ({ in: async () => ({ data: [] }) }) }) };
const basic = { role: 'user', subscription_tier: 'basic' };
const free = { role: 'user', subscription_tier: 'free' };
const photo = (size = 1000) => ({ name: 'a.jpg', type: 'image/jpeg', size });
const photos = n => Array(n).fill('image/webp');
const check = async (profile, extra) => uploadBlock({
  limits: await getMediaLimits(admin, profile, false, null),
  files: [photo()], existing: [], section: [], hasSection: true, ...extra,
});

describe('uploadBlock', () => {
  it('refuses photos on Free', async () => {
    expect((await check(free)).status).toBe(403);
  });
  it('refuses the 11th photo in a Basic section', async () => {
    expect(await check(basic, { section: photos(9), existing: photos(9) })).toBeNull();
    expect((await check(basic, { section: photos(10), existing: photos(10) })).status).toBe(403);
  });
  it('refuses the 21st photo on a Basic document, with or without a section', async () => {
    expect((await check(basic, { existing: photos(20), hasSection: false })).status).toBe(403);
  });
  it('refuses a too large photo, a video on Basic and an unknown type', async () => {
    expect((await check(basic, { files: [photo(21 * 1024 * 1024)] })).status).toBe(400);
    expect((await check(basic, { files: [{ name: 'a.mp4', type: 'video/mp4', size: 1 }] })).status).toBe(403);
    expect((await check(basic, { files: [{ name: 'a.svg', type: 'image/svg+xml', size: 1 }] })).status).toBe(400);
  });
  it('knows a HEIC photo without a type', () => {
    expect(fileType({ name: 'IMG.HEIC', type: '' })).toEqual({ kind: 'image', mime: 'image/heic' });
  });
});
