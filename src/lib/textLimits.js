// Length limits for text fields, used as maxLength={LIMIT.x}. Never above the database
// limits in migration 224, so a user is stopped while typing and not on save.
// Single-line inputs are short; text areas allow much more.
export const LIMIT = {
  search: 100,
  name: 200,      // names, titles, labels, work types
  line: 500,      // one-line descriptions and notes
  email: 254,
  phone: 40,
  url: 500,
  address: 300,
  code: 50,       // tax, bank, offer and invoice numbers, zip
  unit: 30,
  slug: 60,
  prompt: 8000,   // text areas whose content goes to the AI (= MAX_USER_TEXT in promptGuard)
  text: 5000,     // descriptions, notes, messages
  long: 20000,    // offer terms, diary text, survey notes
};
