import { stepsColumn } from '@/lib/itemSteps';

const must = ({ data, error }) => { if (error) throw new Error(error.message); return data || []; };

const rowsOf = async (admin, table, quoteId) =>
  must(await admin.from(table).select('*').eq('quote_id', quoteId).order('created_at'));

async function copyTerms(admin, source, quote) {
  const { terms_attachments, custom_terms_pdf_url, custom_terms_pdf_name } = source;
  const update = {};
  if (Array.isArray(terms_attachments) && terms_attachments.length) update.terms_attachments = terms_attachments;
  if (custom_terms_pdf_url) Object.assign(update, { custom_terms_pdf_url, custom_terms_pdf_name: custom_terms_pdf_name ?? null });
  if (Object.keys(update).length) must(await admin.from('quotes').update(update).eq('id', quote.id));
}

/**
 * Copies everything inside a quote into a new one: sections, lines, photos, sketches and
 * attached terms. A stored file is never copied: both point at it (see lib/mediaUsage.js). `withSections` false is the
 * user's choice to leave the sections and lines out. Throws if any part cannot be copied.
 */
export async function copyQuoteContent(admin, { source, quote, userId, withSections }) {
  const sectionId = new Map();

  if (withSections) {
    const [sections, entries] = await Promise.all(['quote_sections', 'quote_entries'].map(t => rowsOf(admin, t, source.id)));
    for (const { id, quote_id, survey_entry_id, created_at, ...fields } of sections) {
      const { data, error } = await admin.from('quote_sections')
        .insert([{ ...fields, quote_id: quote.id }]).select('id').single();
      if (error) throw new Error(error.message);
      sectionId.set(id, data.id);
    }
    const lines = entries.map(({ id, quote_id, survey_entry_id, created_at, ...e }) => ({
      ...e,
      ...stepsColumn(e.steps),
      quote_id: quote.id,
      user_id: userId,
      section_id: e.section_id ? sectionId.get(e.section_id) ?? null : null,
      amount_huf: Number(e.amount_huf || 0),
    }));
    if (lines.length) must(await admin.from('quote_entries').insert(lines, { defaultToNull: false }));
  }

  const drawings = (await rowsOf(admin, 'quote_drawings', source.id))
    .filter(d => !d.section_id || sectionId.has(d.section_id));
  if (drawings.length) {
    must(await admin.from('quote_drawings').insert(drawings.map(d => ({
      quote_id: quote.id, section_id: d.section_id ? sectionId.get(d.section_id) : null,
      svg_data: d.svg_data, created_by: userId,
    }))));
  }

  const media = must(await admin.from('media_items').select('*')
    .eq('document_type', 'quote').eq('document_id', source.id).order('created_at'));
  for (const { id, created_at, ...m } of media) {
    const ofSection = m.owner_type === 'quote_section';
    if (ofSection && !sectionId.has(m.owner_id)) continue;
    must(await admin.from('media_items').insert([{
      ...m, document_id: quote.id, owner_id: ofSection ? sectionId.get(m.owner_id) : quote.id, created_by: userId,
    }]));
  }

  await copyTerms(admin, source, quote);
}
