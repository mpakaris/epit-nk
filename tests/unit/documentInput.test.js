import { describe, it, expect } from 'vitest';
import { documentFieldError, amountError, wholeForints, dateError } from '@/lib/documentInput';

describe('document input checks', () => {
  it.each([{ title: '' }, { title: '   ' }, { name: null }, { tax_percent: -50 }, { tax_percent: 101 }, { tax_percent: 'x' }])('refuses %j', f => {
    expect(documentFieldError(f)).toBeTruthy();
  });
  it('passes a partial update and normal values', () => {
    expect(documentFieldError({ status: 'sent' })).toBeNull();
    expect(documentFieldError({ title: 'Fürdő', tax_percent: 27 })).toBeNull();
  });
  it.each([undefined, null, 'abc', 1e15, Infinity])('refuses the amount %j', v => expect(amountError(v)).toBeTruthy());
  it('allows zero, refuses negatives', () => {
    expect(amountError(0)).toBeNull();
    expect(amountError(-5000)).toBeTruthy();
  });
});

describe('offer line amounts', () => {
  it('rounds forints and refuses negatives', () => {
    expect(wholeForints('999.5')).toBe(1000);
    expect(wholeForints('')).toBe(null);
    expect(amountError(-3000)).toBe('Az összeg nem lehet negatív.');
  });
});

describe('calendar dates', () => {
  it.each(['holnap', '', null, '2027-13-40'])('refuses %j', v => expect(dateError(v)).toBeTruthy());
  it('accepts a day', () => expect(dateError('2027-01-05')).toBeNull());
});
