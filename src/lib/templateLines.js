/** A template's lines, checked and written so that a failed save never loses the old ones. */

export const LINE_ERROR = 'A sablon minden tételéhez nevet kell megadni.';

export const linesAreNamed = entries => Array.isArray(entries) && entries.every(e => String(e?.name ?? '').trim());

export function templateRows(templateId, entries) {
  return entries.map((e, i) => ({
    template_id:          templateId,
    sort_order:           i + 1,
    name:                 e.name,
    entry_type:           e.entry_type === 'labor' ? 'labour' : (e.entry_type || 'other'),
    unit:                 e.unit || '',
    qty_formula:          e.qty_formula || 'fixed',
    qty_rate:             e.qty_rate ?? 1,
    suggested_price_huf:  e.suggested_price_huf ?? null,
    section:              e.section || 'fo_munka',
    pricing_product_id:   e.pricing_product_id ?? null,
    pricing_product_name: e.pricing_product_name ?? null,
  }));
}

/** New lines go in first; the old ones are removed only after that worked. Returns an error or null. */
export async function replaceTemplateLines(admin, templateId, entries) {
  const { data: old, error: readErr } = await admin.from('template_entries').select('id').eq('template_id', templateId);
  if (readErr) return readErr;
  if (entries.length) {
    const { error } = await admin.from('template_entries').insert(templateRows(templateId, entries));
    if (error) return error;
  }
  if (!old.length) return null;
  const { error } = await admin.from('template_entries').delete().in('id', old.map(r => r.id));
  return error;
}
