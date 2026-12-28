/** Name for "Dear …" in a mail to a client we have no name for. */
const FALLBACK = { hu: 'Ügyfelünk', de: 'Kundin, sehr geehrter Kunde', en: 'Customer' };
export const greetingName = (name, locale) => name?.trim() || FALLBACK[locale] || FALLBACK.hu;
