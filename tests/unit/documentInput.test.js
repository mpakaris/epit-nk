import { describe, it, expect } from 'vitest';
import { documentFieldError, amountError } from '@/lib/documentInput';

describe('document input checks', () => {
  it.each([{ title: '' }, { title: '   ' }, { name: null }, { tax_percent: -50 }, { tax_percent: 101 }, { tax_percent: 'x' }])('refuses %j', f => {
    expect(documentFieldError(f)).toBeTruthy();
  });
  it('passes a partial update and normal values', () => {
    expect(documentFieldError({ status: 'sent' })).toBeNull();
    expect(documentFieldError({ title: 'Fürdő', tax_percent: 27 })).toBeNull();
  });
  it.each([undefined, null, 'abc', 1e15, Infinity])('refuses the amount %j', v => expect(amountError(v)).toBeTruthy());
  it('allows zero and discounts', () => {
    expect(amountError(0)).toBeNull();
    expect(amountError(-5000)).toBeNull();
  });
});
