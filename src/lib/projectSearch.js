// Search and filtering over the project groups built by projectGroups.js.
import { normalizeHU } from '@/lib/utils';

// A word such as "ajánlat" in the query asks for that kind of document
const TYPE_WORDS = {
  prechecks: ['elozetes', 'precheck', 'anfrage'],
  surveys:  ['felmeres', 'aufmass', 'aufmaß', 'survey'],
  quotes:   ['ajanlat', 'arajanlat', 'angebot', 'quote', 'offer'],
  projects: ['projekt', 'project'],
};

export const EMPTY_FILTER = { type: 'all', status: 'all' };

export const isFiltering = (query, filter) => !!(query || '').trim() || filter.type !== 'all';

// Gross total per quote, from its items
export function quoteTotals(quotes, entries) {
  const net = {};
  for (const e of entries) net[e.quote_id] = (net[e.quote_id] || 0) + Number(e.amount_huf || 0);
  return Object.fromEntries(quotes.map(q => [q.id, Math.round((net[q.id] || 0) * (1 + Number(q.tax_percent || 0) / 100))]));
}

// Item texts per quote, for searching inside offers
export function quoteItems(entries, sections) {
  const map = {};
  const add = (id, text) => { if (text) (map[id] ||= []).push(text); };
  for (const s of sections) add(s.quote_id, s.name);
  for (const e of entries) {
    add(e.quote_id, e.work_description);
    add(e.quote_id, e.notes);
    add(e.quote_id, e.pricing_product_name);
  }
  return map;
}

export const groupDocs = (g) => [...g.prechecks, ...g.surveys, ...g.quotes, ...g.projects];

function matchGroup(group, tokens, { clientById, items, totals }) {
  const docs = groupDocs(group);
  const client = docs.map(d => clientById.get(d.client_id)).find(Boolean);
  const has = (text) => (token) => normalizeHU(text || '').includes(token);
  const result = { score: 0, docs: {}, clientId: null, address: '' };

  for (const token of tokens) {
    let hit = false;
    const mark = (doc, item) => { result.docs[doc.id] ||= {}; if (item) result.docs[doc.id].item = item; };

    const type = token.length >= 4 && Object.keys(TYPE_WORDS).find(k => TYPE_WORDS[k].some(w => normalizeHU(w).startsWith(token)));
    if (type && group[type].length) { hit = true; group[type].forEach(d => mark(d)); }

    if (has(client?.name)(token)) { hit = true; result.score += 6; result.clientId = client.id; }
    if (has(client?.email)(token)) { hit = true; result.score += 2; result.clientId = client.id; }
    const digits = /^\d{4,}$/.test(token);
    if (digits && (client?.phone || '').replace(/\D/g, '').includes(token)) { hit = true; result.score += 2; result.clientId = client.id; }

    // A pre-check carries its contact itself; there is no client record yet
    for (const pc of group.prechecks) {
      if ([pc.contact_name, pc.contact_email].some(v => has(v)(token))
        || (digits && (pc.contact_phone || '').replace(/\D/g, '').includes(token))) { hit = true; result.score += 4; mark(pc); }
    }

    const address = [client?.address, ...docs.map(d => d.location)].find(a => has(a)(token));
    if (address) { hit = true; result.score += 2; result.address = address; }
    if (has(group.title)(token)) { hit = true; result.score += 5; }

    for (const doc of docs) {
      if (has(doc.title || doc.name)(token)) { hit = true; result.score += 1; mark(doc); }
      if (has(doc.offer_number)(token)) { hit = true; result.score += 8; mark(doc); }
      const item = (items[doc.id] || []).find(t => has(t)(token));
      if (item) { hit = true; result.score += 3; mark(doc, item); }
      if (/^\d{3,}$/.test(token) && String(totals[doc.id] || '').startsWith(token)) { hit = true; result.score += 3; mark(doc); }
    }
    if (!hit) return null;
  }
  return result;
}

/**
 * Returns [{ group, match, docs }] for one workspace. `docs` are the documents to list under the card:
 * those of the chosen type, or those the search found.
 */
export function searchProjects(groups, { query = '', filter = EMPTY_FILTER, clients = [], items = {}, totals = {} }) {
  const tokens = normalizeHU(query.trim()).split(/\s+/).filter(Boolean);
  const context = { clientById: new Map(clients.map(c => [c.id, c])), items, totals };
  const { type, status } = filter;
  const list = { precheck: 'prechecks', survey: 'surveys', quote: 'quotes', project: 'projects' }[type];
  const rows = [];

  for (const group of groups) {
    if (type === 'closed' && !group.closed) continue;
    if (type === 'all' && !tokens.length && group.closed) continue;
    let ofType = list ? group[list] : [];
    if (type === 'quote' && status !== 'all') ofType = ofType.filter(q => (q.status || 'draft') === status);
    if (list && !ofType.length) continue;

    const match = matchGroup(group, tokens, context);
    if (!match) continue;

    const all = groupDocs(group);
    rows.push({ group, match, docs: list ? ofType : all.filter(d => d.id in match.docs) });
  }
  // Best match first; groups arrive sorted by latest activity and the sort is stable
  return tokens.length ? rows.sort((a, b) => b.match.score - a.match.score) : rows;
}

// Offers and surveys are counted as documents, everything else as projects
export const resultCount = (rows, filter) =>
  filter.type === 'quote' || filter.type === 'survey' ? rows.reduce((n, r) => n + r.docs.length, 0) : rows.length;
