/**
 * What the client sees of a quote (mail, PDF, portal): lines still at 0 are left out,
 * and so is a section with nothing left. Discounts (negative) stay.
 */
export const pricedLines = entries => (entries || []).filter(e => Number(e.amount_huf || 0) !== 0);

export function pricedSections(sections, entries) {
  const used = new Set(pricedLines(entries).map(e => e.section_id));
  return (sections || []).filter(s => used.has(s.id));
}
