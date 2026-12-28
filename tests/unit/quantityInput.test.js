import { describe, it, expect } from 'vitest';
import { quantityError } from '@/lib/documentInput';

describe('quantity typed into a document line', () => {
  it.each([null, undefined, '', 0, 2.5, '12', 1_000_000])('accepts %s', value => expect(quantityError(value)).toBeNull());
  it.each(['abc', -1, 1e20, NaN, Infinity])('refuses %s with a message', value => expect(quantityError(value)).toMatch(/mennyiség/i));
});
