import { describe, it, expect } from 'vitest';
import { calculateProjectFinancials } from '@/lib/calculations';

describe('invoices issued to the client', () => {
  const invoices = [
    { id: 'a', project_id: 'p', value_huf: 1000, category: 'material', uploaded_by: 'u1', invoice_target: 'cost' },
    { id: 'b', project_id: 'p', value_huf: 5000, category: 'material', uploaded_by: 'u2', invoice_target: 'client' },
  ];
  const fin = calculateProjectFinancials({ id: 'p' }, invoices, [], [{ id: 'u1' }, { id: 'u2' }], 'u2');

  it('do not count as project cost or as a member paying', () => {
    expect(fin.totalCost).toBe(1000);
    expect(fin.ownPaid).toBe(0);
    expect(fin.categoryTotals.material).toBe(1000);
    expect(fin.costInvoices.map(i => i.id)).toEqual(['a']);
  });

  it('stay in the list of the project’s invoices', () => {
    expect(fin.projectInvoices).toHaveLength(2);
  });
});
