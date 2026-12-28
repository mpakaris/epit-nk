import { describe, it, expect } from 'vitest';
import { formatQuantity } from '@/lib/constants';

describe('formatQuantity', () => {
  it('writes a decimal comma', () => {
    expect(formatQuantity(9.5)).toBe('9,5');
    expect(formatQuantity('2.25')).toBe('2,25');
  });
  it('leaves whole numbers bare', () => {
    expect(formatQuantity(3)).toBe('3');
  });
});
