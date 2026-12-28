/**
 * Server checks for values typed into documents. Each returns a Hungarian message, or null.
 * Only fields that are present are checked, so a partial update passes.
 */
const MAX_INT = 2147483647; // amounts are integer columns

export function documentFieldError(fields) {
  for (const key of ['title', 'name']) {
    if (key in fields && !String(fields[key] ?? '').trim()) return 'A név megadása kötelező!';
  }
  if ('tax_percent' in fields) {
    const tax = Number(fields.tax_percent ?? 0);
    if (!(tax >= 0 && tax <= 100)) return 'Az adókulcs 0 és 100 között lehet.';
  }
  return null;
}

/** Offer lines cannot be negative: the database refuses them. */
export function amountError(value) {
  const n = Number(value ?? NaN);
  if (!Number.isFinite(n)) return 'Az összeg megadása kötelező!';
  if (n < 0) return 'Az összeg nem lehet negatív.';
  return n > MAX_INT ? 'Túl nagy összeg.' : null;
}

const MAX_QTY = 1_000_000;

/** A quantity may be left empty; otherwise it is a number the database can hold. */
export function quantityError(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return 'Érvénytelen mennyiség.';
  if (n < 0) return 'A mennyiség nem lehet negatív.';
  return n > MAX_QTY ? 'Túl nagy mennyiség.' : null;
}

/** Forints are whole numbers in the database; an empty price stays empty. */
export function wholeForints(value) {
  if (value == null || value === '') return null;
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? n : null;
}

/** A calendar day as YYYY-MM-DD. */
export function dateError(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && !Number.isNaN(Date.parse(value)) ? null : 'Érvénytelen dátum.';
}
