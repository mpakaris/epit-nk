import { normalizeHU } from '@/lib/utils';

/** Invoices and labour entries as one list, newest first. A labour row carries isLabour. */
export function costRows(invoices, labour) {
  const day = (row) => row.date || row.created_at || '';
  return [
    ...invoices,
    ...labour.map(entry => ({
      ...entry,
      isLabour: true,
      category: 'labour',
      description: entry.labour_type || entry.description,
    })),
  ].sort((a, b) => day(b).localeCompare(day(a)));
}

export function filterCosts(rows, { search = '', category = null, uploader = null } = {}) {
  const q = normalizeHU(search.trim());
  return rows.filter(row =>
    (!category || row.category === category)
    && (!uploader || row.uploader_name === uploader)
    && (!q || normalizeHU(row.description).includes(q) || normalizeHU(row.uploader_name).includes(q)));
}
