import { describe, it, expect, vi } from 'vitest';

const copied = [];
let copyFails = false;
vi.mock('@/lib/r2', () => ({
  copyR2Object: vi.fn(async (from, to) => { if (copyFails) throw new Error('storage'); copied.push([from, to]); }),
  r2PublicUrl: key => `https://files/${key}`,
  diaryMediaKey: entity => `${entity}/images/new.webp`,
}));

const { copySurveyContent } = await import('@/lib/surveyCopy');

function fakeDb(tables) {
  const inserted = {};
  let n = 0;
  return {
    inserted,
    from: table => ({
      select: () => ({ eq: () => ({ order: async () => ({ data: tables[table] || [] }) }) }),
      insert: rows => {
        (inserted[table] ||= []).push(...rows);
        const result = { data: { id: `new-${++n}` } };
        return { select: () => ({ single: async () => result }), then: done => done(result) };
      },
    }),
  };
}

const source = {
  survey_entries: [{ id: 's1', survey_id: 'old', name: 'Nappali', voice_notes: ['v'] }],
  survey_entry_items: [{ id: 'i1', entry_id: 's1', survey_id: 'old', description: 'Festés', quote_entry_id: 'q' }],
  survey_drawings: [{ id: 'd1', entry_id: 's1', svg_data: '<svg/>' }],
  survey_media: [{ id: 'm1', entry_id: null, drive_file_id: 'me/images/old.webp', thumbnail_url: 'x', mime_type: 'image/webp' }],
};
const run = db => copySurveyContent(db, { sourceId: 'old', survey: { id: 'copy' }, userId: 'me', userName: 'Me' });

describe('duplicating a survey', () => {
  it('copies sections, items, sketches and files', async () => {
    const db = fakeDb(source);
    await run(db);
    expect(db.inserted.survey_entries[0]).toMatchObject({ survey_id: 'copy', name: 'Nappali', voice_notes: ['v'] });
    expect(db.inserted.survey_entry_items[0]).toMatchObject({ survey_id: 'copy', entry_id: 'new-1', owner_id: 'me' });
    expect(db.inserted.survey_entry_items[0]).not.toHaveProperty('quote_entry_id');
    expect(db.inserted.survey_drawings[0]).toMatchObject({ survey_id: 'copy', entry_id: 'new-1', svg_data: '<svg/>' });
    // The copy has its own file, never the original's
    expect(copied).toEqual([['me/images/old.webp', 'me/images/new.webp']]);
    expect(db.inserted.survey_media[0].drive_file_id).toBe('me/images/new.webp');
  });
  it('fails as a whole when a file cannot be copied', async () => {
    copyFails = true;
    await expect(run(fakeDb(source))).rejects.toThrow('storage');
  });
});
