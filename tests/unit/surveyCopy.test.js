import { describe, it, expect } from 'vitest';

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
    // Both point at one stored file
    expect(db.inserted.survey_media[0]).toMatchObject({ survey_id: 'copy', drive_file_id: 'me/images/old.webp' });
  });
  it('fails as a whole when a part cannot be saved', async () => {
    const db = fakeDb(source);
    const from = db.from;
    db.from = table => (table === 'survey_media' ? { ...from(table), insert: () => ({ then: done => done({ error: { message: 'no' } }) }) } : from(table));
    await expect(run(db)).rejects.toThrow('no');
  });
});
