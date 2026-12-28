// What an offer takes over from the survey it is made from.

const SECTION_FIELDS = ['size_m2', 'width_m', 'length_m', 'height_m', 'perimeter_m', 'window_count', 'door_count'];

export const sectionFromSurvey = (entry, quoteId) => ({
  quote_id: quoteId,
  survey_entry_id: entry.id,
  name: entry.name,
  description: entry.description || null,
  sort_order: entry.sort_order,
  ...Object.fromEntries(SECTION_FIELDS.map(f => [f, entry[f] ?? null])),
});

/** AI suggestions nobody accepted stay out of the offer. */
export const acceptedItems = items => (items || []).filter(i => i.is_confirmed !== false);
