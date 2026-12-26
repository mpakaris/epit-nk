/** Copies the chosen sections of one offer, and its section-less items, into another. */
export async function copyQuoteSections({ source, sectionIds, quoteId, userId, createQuoteSection, createQuoteEntry }) {
  const sections = (source.sections || []).filter(s => sectionIds.has(s.id));
  const entries = source.entries || [];
  const copyEntry = (e, sectionId) => createQuoteEntry({
    quoteId, userId, workDescription: e.work_description, amountHuf: e.amount_huf, steps: e.steps,
    notes: e.notes || '', entryType: e.entry_type, quantity: e.quantity, unit: e.unit,
    unitPrice: e.unit_price, sectionId, product: e,
  });
  for (const section of sections) {
    const created = await createQuoteSection(quoteId, {
      name: section.name, description: section.description || null,
      width_m: section.width_m ?? null, length_m: section.length_m ?? null, height_m: section.height_m ?? null,
      window_count: section.window_count || 0, door_count: section.door_count || 0,
      sort_order: section.sort_order ?? 0,
    });
    for (const e of entries.filter(e => e.section_id === section.id)) await copyEntry(e, created.id);
  }
  for (const e of entries.filter(e => !e.section_id)) await copyEntry(e, null);
}
