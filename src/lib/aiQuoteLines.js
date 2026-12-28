// Saving the AI lines the contractor accepted for one offer section. Shared by both UI trees.
import { apiFetch } from '@/lib/apiFetch';

export const lineAmount = (e) => (e.unit_price ? Math.round((e.quantity ?? 1) * e.unit_price) : (e.flat_amount || 0));

export const quoteLineBody = (e, quoteId, sectionId) => ({
  quote_id: quoteId,
  section_id: sectionId,
  entry_type: e.entry_type || 'other',
  work_description: e.work_description,
  quantity: e.quantity ?? null,
  unit: e.unit || null,
  unit_price: e.unit_price ?? null,
  amount_huf: lineAmount(e),
  notes: e.notes || null,
  steps: e.steps,
  pricing_product_id: e.pricing_product_id ?? null,
  pricing_product_name: e.pricing_product_name ?? null,
  pricing_product_url: e.pricing_product_url ?? null,
  pricing_product_image_url: e.pricing_product_image_url ?? null,
});

/**
 * Adds the accepted lines; `replaceIds` are removed only once every new line is saved.
 * Returns the first failed response, or null.
 */
export async function saveAiLines({ quoteId, sectionId, lines, replaceIds = [] }) {
  const post = (e) => apiFetch(`/api/quotes/${quoteId}/entries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(quoteLineBody(e, quoteId, sectionId)),
  });
  const added = await Promise.all(lines.map(post));
  const failed = added.find(r => !r.ok);
  if (failed) return failed;
  const removed = await Promise.all(replaceIds.map(id => apiFetch(`/api/quotes/${quoteId}/entries/${id}`, { method: 'DELETE' })));
  return removed.find(r => !r.ok) || null;
}
