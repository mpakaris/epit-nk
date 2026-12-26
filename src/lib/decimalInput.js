// Text typed into a quantity field: digits with one "." or "," as decimal mark.
export const isDecimalDraft = (text) => /^\d*[.,]?\d*$/.test(text);

export function parseDecimal(text) {
  const value = parseFloat(String(text).replace(',', '.'));
  return Number.isNaN(value) ? 0 : value;
}
