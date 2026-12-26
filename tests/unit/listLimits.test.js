import { describe, it, expect } from 'vitest';
import { listLimitBlock, LIST_LIMITS } from '../../src/lib/listLimits';

describe('listLimitBlock', () => {
  it('refuses a list over its limit', () => {
    for (const [key, max] of Object.entries(LIST_LIMITS))
      expect(listLimitBlock({ [key]: Array(max + 1).fill(1) })?.status, key).toBe(400);
  });
  it('lets through lists within the limit, other values and empty bodies', () => {
    expect(listLimitBlock({ entries: Array(500).fill(1), splits: 'x', other: Array(9999) })).toBeNull();
    expect(listLimitBlock(null)).toBeNull();
  });
});
