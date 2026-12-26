// Which document an AI call was about. `via` follows a part of a document to the document.
const SOURCES = {
  quote: { table: 'quotes', kind: 'Offer' },
  survey: { table: 'surveys', kind: 'Survey' },
  pre_check: { table: 'pre_checks', kind: 'Pre-check' },
  uploaded_quote: { table: 'uploaded_quotes', kind: 'Uploaded offer' },
  invoice: { table: 'invoices', kind: 'Invoice' },
  quote_section: { table: 'quote_sections', via: ['quote_id', 'quote'] },
  survey_entry: { table: 'survey_entries', via: ['survey_id', 'survey'] },
};

const nameOf = (row) => row.title || row.name || row.file_name || row.filename || row.client_name || row.supplier_name || null;

async function byId(admin, table, ids) {
  // A missing name is no reason to hide the calls
  const { data } = await admin.from(table).select('*').in('id', ids);
  return Object.fromEntries((data || []).map(r => [r.id, r]));
}

async function namesFor(admin, type, ids) {
  const source = SOURCES[type];
  if (!source) return {};
  const rows = await byId(admin, source.table, ids);
  if (source.via) {
    const [column, parentType] = source.via;
    const parents = await namesFor(admin, parentType, [...new Set(Object.values(rows).map(r => r[column]))]);
    return Object.fromEntries(Object.values(rows).map(r => [r.id, parents[r[column]]]));
  }
  return Object.fromEntries(Object.values(rows).map(r => [r.id, `${source.kind}: ${nameOf(r) || 'untitled'}`]));
}

/** Adds `user` and `document` to usage rows. */
export async function describeCalls(admin, rows) {
  const types = [...new Set(rows.filter(r => r.entity_id).map(r => r.entity_type))];
  const names = {};
  for (const type of types) {
    names[type] = await namesFor(admin, type, [...new Set(rows.filter(r => r.entity_type === type && r.entity_id).map(r => r.entity_id))]);
  }
  const userIds = [...new Set(rows.map(r => r.user_id).filter(Boolean))];
  const users = userIds.length ? await byId(admin, 'profiles', userIds) : {};
  return rows.map(r => ({
    id: r.id,
    at: r.created_at,
    type: r.call_type,
    model: r.model,
    source: r.source,
    micro: r.cost_usd_micro || 0,
    tokensIn: r.tokens_in,
    tokensOut: r.tokens_out,
    seconds: r.audio_seconds,
    prompt: r.prompt_text,
    response: r.response_text,
    userId: users[r.user_id] ? r.user_id : null,
    user: users[r.user_id]?.display_name || users[r.user_id]?.email || 'No user recorded',
    document: names[r.entity_type]?.[r.entity_id] || null,
  }));
}
