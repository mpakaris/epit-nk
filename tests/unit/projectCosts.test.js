import { describe, expect, it } from 'vitest';
import { costRows, filterCosts } from '@/lib/projectCosts';

const invoices = [
  { id: 'i1', description: 'Csempe', category: 'material', date: '2026-12-20', value_huf: 100, uploader_name: 'Anna' },
  { id: 'i2', description: null, category: 'labour', date: '2026-12-22', value_huf: 200 },
];
const labour = [{ id: 'l1', labour_type: 'Burkolás', date: '2026-12-21', value_huf: 50 }];

describe('project cost list', () => {
  it('lists labour entries with the invoices, newest first, so the list adds up to the total', () => {
    const rows = costRows(invoices, labour);
    expect(rows.map(r => r.id)).toEqual(['i2', 'l1', 'i1']);
    expect(rows.reduce((sum, r) => sum + r.value_huf, 0)).toBe(350);
  });

  it('marks labour entries, which have no invoice sheet to open', () => {
    const rows = costRows(invoices, labour);
    expect(rows.filter(r => r.isLabour).map(r => r.id)).toEqual(['l1']);
    expect(rows.find(r => r.id === 'l1').description).toBe('Burkolás');
  });

  it('filters by category, uploader and accent-free search', () => {
    const rows = costRows(invoices, labour);
    expect(filterCosts(rows, { category: 'labour' }).map(r => r.id)).toEqual(['i2', 'l1']);
    expect(filterCosts(rows, { uploader: 'Anna' }).map(r => r.id)).toEqual(['i1']);
    expect(filterCosts(rows, { search: 'burkolas' }).map(r => r.id)).toEqual(['l1']);
  });
});
