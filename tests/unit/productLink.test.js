import { describe, it, expect } from 'vitest';
import { NO_PRODUCT, productFromItem, productFields, productFromResult, productSources } from '@/lib/productLink';

describe('product link of a line item', () => {
  it('round-trips the stored columns', () => {
    const item = { pricing_product_id: 'p1', pricing_product_name: 'Csempe', pricing_product_image_url: 'i', pricing_product_url: 'u' };
    expect(productFields(productFromItem(item))).toEqual(item);
  });

  it('stores nulls for an unlinked item', () => {
    expect(productFromItem(null)).toEqual(NO_PRODUCT);
    expect(Object.values(productFields(NO_PRODUCT))).toEqual([null, null, null, null]);
  });

  it('adds the brand to the name of a picked product', () => {
    expect(productFromResult({ id: 'p', name: 'Glett', brand: 'Rigips' }).name).toBe('Glett (Rigips)');
    expect(productFromResult({ id: 'p', name: 'Glett' }).name).toBe('Glett');
  });

  it('lists each shop once', () => {
    const shop = { pricing_sources: { slug: 'obi', name: 'OBI' } };
    expect(productSources([shop, shop, {}])).toEqual([{ slug: 'obi', name: 'OBI' }]);
  });
});
