import { describe, it, expect } from 'vitest';
import { isDecimalDraft, parseDecimal } from '@/lib/decimalInput';

describe('quantity input', () => {
  it('keeps decimals with either mark', () => {
    expect(parseDecimal('2.5')).toBe(2.5);
    expect(parseDecimal('2,5')).toBe(2.5);
  });

  it('allows a half-typed number', () => {
    expect(isDecimalDraft('2.')).toBe(true);
    expect(isDecimalDraft('')).toBe(true);
    expect(parseDecimal('')).toBe(0);
  });

  it('refuses letters, signs and a second mark', () => {
    for (const text of ['2a', '-1', '1.2.3', '1,2,3']) expect(isDecimalDraft(text)).toBe(false);
  });
});
