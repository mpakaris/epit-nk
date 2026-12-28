/** Survey fields that describe the job itself, so a copy takes them along. */
export const COPIED_SURVEY_FIELDS = [
  'notes', 'location', 'voice_notes',
  'plot_size_m2', 'garden_size_m2', 'electrical_phases', 'electrical_ampere', 'electrical_voltage',
  'heating_type', 'property_notes',
];

const must = ({ data, error }) => { if (error) throw new Error(error.message); return data || []; };

// The rows of one table that belong to the source, oldest first so their order survives
const rowsOf = async (admin, table, surveyId) =>
  must(await admin.from(table).select('*').eq('survey_id', surveyId).order('created_at'));

/**
 * Copies everything inside a survey into a new one: sections, items, sketches, photos and
 * videos. A stored file is never copied: both point at it (see lib/mediaUsage.js).
 * Throws if any part cannot be copied.
 */
export async function copySurveyContent(admin, { sourceId, survey, userId, userName }) {
  const [entries, items, drawings, media] = await Promise.all(
    ['survey_entries', 'survey_entry_items', 'survey_drawings', 'survey_media']
      .map(table => rowsOf(admin, table, sourceId)),
  );

  const sectionId = new Map();
  for (const { id, survey_id, created_at, updated_at, ...fields } of entries) {
    const { data, error } = await admin.from('survey_entries')
      .insert([{ ...fields, survey_id: survey.id, created_by: userId, created_by_name: userName }])
      .select('id').single();
    if (error) throw new Error(error.message);
    sectionId.set(id, data.id);
  }
  const moved = entryId => (entryId ? sectionId.get(entryId) ?? null : null);

  const newItems = items.filter(i => sectionId.has(i.entry_id))
    // quote_entry_id points at the original's quote line, which the copy has no part in
    .map(({ id, created_at, updated_at, quote_entry_id, ...fields }) => ({
      ...fields, survey_id: survey.id, entry_id: moved(fields.entry_id), owner_id: userId, created_by: userId,
    }));
  if (newItems.length) must(await admin.from('survey_entry_items').insert(newItems));

  if (drawings.length) {
    must(await admin.from('survey_drawings').insert(drawings.map(d => ({
      survey_id: survey.id, entry_id: moved(d.entry_id), svg_data: d.svg_data, created_by: userId,
    }))));
  }

  if (media.length) {
    must(await admin.from('survey_media').insert(media.map(({ id, created_at, ...m }) => ({
      ...m, survey_id: survey.id, entry_id: moved(m.entry_id), uploaded_by: userId,
    }))));
  }
}
