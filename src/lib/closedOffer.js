// What the client agreed to (or turned down) stays as it was.

const TERMS = ['tax_percent', 'offer_terms_text', 'payment_deadline_days', 'payment_method', 'deposit_percent', 'warranty_months',
  'client_id', 'title', 'location', 'description', 'start_date', 'end_date', 'offer_number', 'valid_until'];
const CLOSED = ['accepted', 'rejected'];
const empty = value => value == null || value === '' || value === 0;

/**
 * True when an update would change a price or a term of a closed offer. Filling in a blank
 * one is allowed, and so is any change that reopens the offer in the same request.
 */
export function changesClosedTerms(quote, update) {
  if (!CLOSED.includes(quote?.status)) return false;
  if (update.status && !CLOSED.includes(update.status)) return false;
  return TERMS.some(key => {
    if (!(key in update)) return false;
    const before = quote[key];
    // VAT of 0% is a real rate, not a blank
    if (key === 'tax_percent') return Number(update[key] ?? 27) !== Number(before ?? 27);
    return !empty(before) && String(update[key] ?? '') !== String(before);
  });
}
