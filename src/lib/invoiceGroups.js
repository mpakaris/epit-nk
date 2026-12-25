// Which photos make up which invoice. Pure, used by the API route and the client.
export const MAX_INVOICE_PAGES = 5;

/**
 * Turns the model's answer (1-based page numbers) into groups that cover every photo exactly once.
 * A photo the model left out becomes its own invoice, so the user sees it instead of losing it.
 */
export function normalizeInvoiceGroups(invoices, count) {
  const used = new Set();
  const groups = [];
  for (const invoice of Array.isArray(invoices) ? invoices : []) {
    const pages = [...new Set(Array.isArray(invoice?.pages) ? invoice.pages : [])]
      .filter(p => Number.isInteger(p) && p >= 1 && p <= count && !used.has(p))
      .sort((a, b) => a - b);
    if (!pages.length) continue;
    pages.forEach(p => used.add(p));
    groups.push({ ...invoice, pages });
  }
  for (let p = 1; p <= count; p++) {
    if (!used.has(p)) groups.push({ pages: [p] });
  }
  return groups;
}
