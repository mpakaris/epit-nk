import { normalizeInvoiceGroups } from '@/lib/invoiceGroups';

const pages = (invoices, count) => normalizeInvoiceGroups(invoices, count).map(g => g.pages);

describe('normalizeInvoiceGroups', () => {
  it('keeps a valid answer', () => {
    expect(pages([{ pages: [1, 2] }, { pages: [3] }], 3)).toEqual([[1, 2], [3]]);
  });

  it('drops unknown and repeated pages', () => {
    expect(pages([{ pages: [2, 1, 9] }, { pages: [2] }], 2)).toEqual([[1, 2]]);
  });

  it('never loses a photo the model left out', () => {
    expect(pages([{ pages: [1] }], 3)).toEqual([[1], [2], [3]]);
    expect(pages(null, 1)).toEqual([[1]]);
  });
});
