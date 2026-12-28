import { describe, it, expect } from 'vitest';
import { pricedLines, pricedSections } from '@/lib/clientQuoteLines';

const entries = [{ id: 1, section_id: 'a', amount_huf: 0 }, { id: 2, section_id: 'b', amount_huf: 30000 }, { id: 3, section_id: 'b', amount_huf: -5000 }, { id: 4, section_id: 'a', amount_huf: null }];

describe('lines shown to the client', () => {
  it('drops unpriced lines and keeps discounts', () => expect(pricedLines(entries).map(e => e.id)).toEqual([2, 3]));
  it('drops a section with nothing priced', () => expect(pricedSections([{ id: 'a' }, { id: 'b' }, { id: 'c' }], entries)).toEqual([{ id: 'b' }]));
});
