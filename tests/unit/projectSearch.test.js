import { buildProjectGroups } from '@/lib/projectGroups';
import { searchProjects, resultCount, quoteTotals, quoteItems, isFiltering, EMPTY_FILTER } from '@/lib/projectSearch';

const clients = [
  { id: 'c1', name: 'Szabó Gábor', phone: '+36 30 111 2201', address: 'Győr, Kert utca 12.' },
  { id: 'c2', name: 'Varga Dóra', address: 'Győr, Szabó Dezső utca 7.' },
];
const doc = (id, extra) => ({ id, title: id, created_at: '2026-01-01T10:00:00Z', ...extra });
const entries = [{ quote_id: 'q1', amount_huf: 1000, work_description: 'Csempézés' }];
const quotes = [
  doc('q1', { title: 'Konyha', client_id: 'c1', status: 'sent', offer_number: 'AJ-41', tax_percent: 27 }),
  doc('q2', { title: 'Parketta', client_id: 'c2', status: 'accepted' }),
];
const groups = buildProjectGroups({
  clients,
  quotes,
  surveys: [doc('s1', { title: 'Tető', client_id: 'c1' })],
  projects: [doc('p1', { title: undefined, name: 'Pince', status: 'closed' })],
});
const context = { clients, items: quoteItems(entries, []), totals: quoteTotals(quotes, entries) };
const titles = (query, filter = EMPTY_FILTER) => searchProjects(groups, { ...context, query, filter }).map(r => r.group.title).sort();

describe('searchProjects', () => {
  it('matches client names and street names, client first', () => {
    const rows = searchProjects(groups, { ...context, query: 'szabo', filter: EMPTY_FILTER });
    expect(rows).toHaveLength(3);
    expect(rows.at(-1).group.title).toBe('Parketta');
  });

  it('requires every word, and reads a document word as its type', () => {
    expect(titles('szabo ajanlat')).toEqual(['Konyha', 'Parketta']);
  });

  it('finds an offer by item, number, total and phone', () => {
    for (const q of ['csempe', 'aj-41', '1270', '2201']) expect(titles(q)).toContain('Konyha');
    const [row] = searchProjects(groups, { ...context, query: 'csempe', filter: EMPTY_FILTER });
    expect(row.docs.map(d => d.id)).toEqual(['q1']);
    expect(row.match.docs.q1.item).toBe('Csempézés');
  });

  it('hides closed projects unless searched or asked for', () => {
    expect(titles('')).not.toContain('Pince');
    expect(titles('pince')).toEqual(['Pince']);
    expect(titles('', { type: 'closed', status: 'all' })).toEqual(['Pince']);
  });

  it('filters offers by status and counts documents', () => {
    const filter = { type: 'quote', status: 'sent' };
    const rows = searchProjects(groups, { ...context, filter });
    expect(rows.map(r => r.group.title)).toEqual(['Konyha']);
    expect(resultCount(rows, filter)).toBe(1);
    expect(isFiltering('', filter)).toBe(true);
  });
});

describe('pre-check search', () => {
  const withPreCheck = buildProjectGroups({
    preChecks: [doc('c1', { title: 'Kazán', contact_name: 'Nagy Éva', contact_phone: '+36 20 555 1234', status: 'pending' })],
  });
  const find = (query, filter = EMPTY_FILTER) => searchProjects(withPreCheck, { query, filter }).map(r => r.group.title);

  it('finds it by contact name, phone and type', () => {
    for (const q of ['nagy', '5551234', 'elozetes']) expect(find(q)).toEqual(['Kazán']);
    expect(find('', { type: 'precheck', status: 'all' })).toEqual(['Kazán']);
  });
});
