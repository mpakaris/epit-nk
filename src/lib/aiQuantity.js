/**
 * The quantity of an AI-generated line, from the model's basis and rate.
 * A room area only measures m² work: any other unit is counted, never multiplied by the area.
 */
const unitKey = unit => String(unit || '').trim().toLowerCase().replace('²', '2');
const round1 = n => Math.round(n * 10) / 10;

/** @returns {{ quantity: number, priceable: boolean }} priceable is false for a guessed count */
export function lineQuantity({ unit, basis = 'fixed', rate }, dims = {}) {
  if (unitKey(unit) === 'alk') return { quantity: 1, priceable: true };
  const r = rate == null ? NaN : Number(rate);
  if (!(r > 0)) return { quantity: 1, priceable: true };
  if (basis === 'fixed') return { quantity: round1(r), priceable: true };
  if (unitKey(unit) !== 'm2') return { quantity: 1, priceable: false };
  const dim = dims[basis];
  return { quantity: dim != null ? round1(dim * r) : round1(r), priceable: true };
}

/**
 * The unit price of a line the AI changed. A price the contractor typed is never replaced;
 * an estimate stored for another unit is dropped.
 * @returns {{ unitPrice: number|null, typed: boolean }}
 */
export function updatedUnitPrice({ existing, unit, matched }) {
  if (existing?.is_price_estimated === false && existing.suggested_unit_price_huf != null) {
    return { unitPrice: existing.suggested_unit_price_huf, typed: true };
  }
  const stored = unitKey(unit) === unitKey(existing?.unit) ? existing?.suggested_unit_price_huf ?? null : null;
  return { unitPrice: matched ?? stored, typed: false };
}
