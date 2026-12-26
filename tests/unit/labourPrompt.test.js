import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/aiService', () => ({ openaiEmbed: async () => ({ embedding: [0] }) }));

const { workOnly } = await import('@/lib/labourPrompt');
const { priceLines } = await import('@/lib/priceList');
const { lineQuantity, updatedUnitPrice } = await import('@/lib/aiQuantity');
const { fetchPastQuoteContext, priceKey } = await import('@/lib/aiContext');

describe('AI work lines', () => {
  it('drops materials', () => {
    expect(workOnly([{ entry_type: 'material' }, { entry_type: 'labour' }])).toEqual([{ entry_type: 'labour' }]);
  });

  it('takes the own price first, else the matched row, and never guesses', () => {
    const own = new Map([[priceKey('Burkolás', 'm2'), 9000]]);
    const list = [{ code: 'P1', unit: 'm²', rate_huf: 3000 }, { code: 'P2', unit: 'h', rate_huf: 12000 }];
    expect(priceLines([
      { name: 'burkolás', unit: 'm²', price_code: 'P1' },
      { name: 'Festés', unit: 'm²', price_code: 'P1' },
      { name: 'Fugázás', unit: 'm²', price_code: null },
      { name: 'Vízcső', unit: 'alk', price_code: 'P2' },
      { name: 'Csempézés', unit: 'm²', price_code: 'P99' },
    ], { own, list })).toEqual([9000, 3000, null, null, null]);
  });

  it('passes on only the work lines of other users\' offers, never their text', async () => {
    const admin = {
      rpc: async name => ({ data: name === 'uploaded_quotes_personal_search' ? [] : [{ id: 'q1', file_name: 'Kovacs Anna', content: 'Kovacs Anna, Fo utca 1' }] }),
      from: () => ({ select: () => ({ in: async () => ({ data: [{ structured_items: { labour_items: [{ normalized_text: 'Bontás', unit: 'm²', original_text: 'Kovacs Anna bontás' }] } }] }) }) }),
    };
    const context = await fetchPastQuoteContext(admin, 'u', 'csempe burkolás');
    expect(context).toContain('Bontás (m²)');
    expect(context).not.toMatch(/Kovacs|utca/);
  });
});

describe('lineQuantity', () => {
  const dims = { floor_area: 20 };
  it('multiplies by the room area only for m² work', () => {
    expect(lineQuantity({ unit: 'm²', basis: 'floor_area', rate: 1 }, dims)).toEqual({ quantity: 20, priceable: true });
    expect(lineQuantity({ unit: 'alk', basis: 'floor_area', rate: 1 }, dims).quantity).toBe(1);
    expect(lineQuantity({ unit: 'db', basis: 'floor_area', rate: 1 }, dims)).toEqual({ quantity: 1, priceable: false });
    expect(lineQuantity({ unit: 'fm', basis: 'fixed', rate: 7.25 }, dims)).toEqual({ quantity: 7.3, priceable: true });
  });
});

describe('updatedUnitPrice', () => {
  const stored = { unit: 'm²', suggested_unit_price_huf: 4000 };
  it('keeps a typed price and drops an estimate made for another unit', () => {
    expect(updatedUnitPrice({ existing: { ...stored, is_price_estimated: false }, unit: 'm²', matched: 9000 }))
      .toEqual({ unitPrice: 4000, typed: true });
    expect(updatedUnitPrice({ existing: { ...stored, is_price_estimated: true }, unit: 'm²', matched: 9000 }).unitPrice).toBe(9000);
    expect(updatedUnitPrice({ existing: { ...stored, is_price_estimated: true }, unit: 'db', matched: null }).unitPrice).toBeNull();
  });
});
