import { describe, it, expect, vi } from 'vitest';

const copied = [];
vi.mock('@/lib/r2', () => ({
  copyR2Object: vi.fn(async (from, to) => { copied.push(from); }),
  r2PublicUrl: key => `https://files/${key}`,
  diaryMediaKey: entity => `${entity}/images/new.webp`,
}));

const { copyQuoteContent } = await import('@/lib/quoteCopy');

function fakeDb(tables) {
  const inserted = {}, updated = {};
  const read = table => {
    const q = { eq: () => q, order: async () => ({ data: tables[table] || [] }) };
    return q;
  };
  return {
    inserted, updated,
    from: table => ({
      select: () => read(table),
      update: values => { updated[table] = values; return { eq: async () => ({}) }; },
      insert: rows => {
        (inserted[table] ||= []).push(...rows);
        const result = { data: { id: 'new-section' } };
        return { select: () => ({ single: async () => result }), then: done => done(result) };
      },
    }),
  };
}

const tables = {
  quote_sections: [{ id: 's1', quote_id: 'old', name: 'Fürdő', size_m2: 6 }],
  quote_entries: [{ id: 'e1', quote_id: 'old', section_id: 's1', work_description: 'Festés', amount_huf: 10 }],
  quote_drawings: [{ id: 'd1', section_id: 's1', svg_data: '<svg/>' }],
  media_items: [{ id: 'm1', owner_type: 'quote_section', owner_id: 's1', r2_key: 'me/images/a.webp', document_type: 'quote', document_id: 'old' }],
};
const source = { id: 'old', terms_attachments: [{ id: 't', name: 'aszf.pdf', r2_key: 'terms/quotes/old/t.pdf' }] };
const run = (db, withSections) => copyQuoteContent(db, { source, quote: { id: 'copy' }, userId: 'me', withSections });

describe('duplicating a quote', () => {
  it('copies sections, lines, sketches, photos and terms', async () => {
    const db = fakeDb(tables);
    await run(db, true);
    expect(db.inserted.quote_sections[0]).toMatchObject({ quote_id: 'copy', size_m2: 6 });
    expect(db.inserted.quote_entries[0]).toMatchObject({ quote_id: 'copy', section_id: 'new-section', user_id: 'me' });
    expect(db.inserted.quote_drawings[0]).toMatchObject({ quote_id: 'copy', section_id: 'new-section' });
    expect(db.inserted.media_items[0]).toMatchObject({ document_id: 'copy', owner_id: 'new-section', r2_key: 'me/images/new.webp' });
    expect(db.updated.quotes.terms_attachments[0].r2_key).toMatch(/^terms\/quotes\/copy\//);
    expect(copied).toEqual(['me/images/a.webp', 'terms/quotes/old/t.pdf']);
  });
  it('leaves out section content when the user says so', async () => {
    const db = fakeDb(tables);
    await run(db, false);
    expect(db.inserted).toEqual({});
  });
});
