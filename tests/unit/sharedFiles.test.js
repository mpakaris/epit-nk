import { describe, it, expect, vi, beforeEach } from 'vitest';

const deleted = [];
vi.mock('@/lib/r2', () => ({ deleteFromR2: async key => { deleted.push(key); }, r2PublicUrl: key => `https://files/${key}` }));
const { deleteFileIfUnused } = await import('@/lib/mediaUsage');

// `holds` names the table that still points at the file
const db = ({ holds, broken } = {}) => ({
  from: table => {
    const answer = async () => (table === broken ? { error: { message: 'x' } } : { data: table === holds ? [{ id: 1 }] : [] });
    const q = { eq: () => q, contains: () => q, limit: answer };
    return { select: () => q };
  },
});

describe('a stored file shared by several documents', () => {
  beforeEach(() => { deleted.length = 0; });
  it('is deleted once nothing points at it', async () => {
    expect(await deleteFileIfUnused(db(), 'k')).toBe(true);
    expect(deleted).toEqual(['k']);
  });
  it.each(['survey_media', 'media_items', 'pre_check_media', 'diary_photos', 'payment_item_files', 'quotes', 'profiles'])(
    'stays while %s still uses it', async holds => {
      expect(await deleteFileIfUnused(db({ holds }), 'k')).toBe(false);
      expect(deleted).toEqual([]);
    });
  it('stays when a lookup fails', async () => {
    await deleteFileIfUnused(db({ broken: 'media_items' }), 'k');
    expect(deleted).toEqual([]);
  });
});
