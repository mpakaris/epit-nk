import { describe, it, expect } from 'vitest';
import { PRICE_EUR, approxHuf, planPrice } from '../../src/lib/prices';

describe('plan prices', () => {
  it('shows the euro price with a rounded forint guide', () => {
    expect(planPrice('basic', 'en')).toBe('€10.99 (≈ 4 000 Ft)');
    expect(planPrice('l', 'en')).toBe('€45 (≈ 16 500 Ft)');
    expect(approxHuf(75)).toBe('≈ 27 400 Ft');
  });
  it('has a price for every plan that can be bought', () => {
    expect(Object.keys(PRICE_EUR)).toEqual(['basic', 'premium', 's', 'm', 'l']);
  });
});
