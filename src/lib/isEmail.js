/** Shape check only: something@domain.tld, no spaces. */
export const isEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '').trim());
