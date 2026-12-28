import { describe, it, expect, vi } from 'vitest';

// The AI may only remove what the caller may remove (docs/_audit/collective-permissions-2026-12-26.md)
const { db } = vi.hoisted(() => ({ db: {} }));
const removed = []; // ids the AI proposes to remove
const added = [];
// The real columns: a query naming any other one fails, as it does in the database
const ITEM_COLUMNS = ['id', 'survey_id', 'entry_id', 'description', 'entry_type', 'unit', 'quantity', 'sort_order', 'created_by', 'is_confirmed', 'suggested_unit_price_huf', 'is_price_estimated'];

function from(table) {
  let rows = db.tables[table] || [];
  let error = null;
  const check = k => { if (table === 'survey_entry_items' && !ITEM_COLUMNS.includes(k)) error = { message: `no column ${k}` }; };
  const q = {
    select: () => q, order: () => q,
    eq: (k, v) => { check(k); rows = rows.filter(r => r[k] === v); return q; },
    is: (k) => { check(k); return q; },
    in: () => q,
    delete: () => { throw new Error('the AI must not delete'); },
    update: values => ({ eq: async (k, id) => { if (values.proposed_change?.action === 'remove') removed.push(id); return {}; } }),
    insert: values => { added.push(...values); return { select: async () => ({ data: values }) }; },
    single: async () => ({ data: rows[0] || null, error }),
    then: resolve => resolve({ data: error ? null : rows, error }),
  };
  return q;
}

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from }) }));
vi.mock('@/lib/audit', () => ({ logAudit: () => {} }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: db.me } } }) } }) }));
vi.mock('@/lib/aiService', () => ({ openaiChat: async () => ({ content: JSON.stringify(db.reply || { remove: ['owners', 'helpers'] }) }) }));
vi.mock('@/lib/surveyAccess', () => ({ checkSurveyAccess: async () => ({ allowed: true, isOwner: db.me === 'boss', memberRole: db.me === 'boss' ? 'owner' : 'contributor' }) }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/collectiveGuard', () => ({ checkCollectiveStatus: async () => null }));
vi.mock('@/lib/aiGate', () => ({ aiPromptBlock: async () => null }));
vi.mock('@/lib/promptGuard', () => ({ userText: t => String(t || ''), promptBlockedResponse: () => null }));
vi.mock('@/lib/aiContext', () => ({ fetchOwnTemplates: async () => ({ text: '', prices: new Map() }), fetchDefaultTemplates: async () => '', fetchPastQuoteContext: async () => '', priceKey: () => '' }));

const route = await import('../../src/app/api/surveys/[id]/entries/[entryId]/generate-items/route');

async function ask(me) {
  removed.length = 0;
  const item = (id, created_by) => ({ id, created_by, survey_id: 's1', entry_id: 'r1', is_confirmed: true, description: id });
  Object.assign(db, { me, tables: {
    profiles: [{ id: me, role: 'user' }],
    surveys: [{ id: 's1', owner_id: 'boss', collective_id: 'c1' }],
    survey_entries: [{ id: 'r1', survey_id: 's1', name: 'Bath' }],
    survey_entry_items: [item('owners', 'boss'), item('helpers', 'helper')],
  } });
  const res = await route.POST(new Request('http://test', { method: 'POST', body: JSON.stringify({ deltaPrompt: 'remove all' }) }), { params: Promise.resolve({ id: 's1', entryId: 'r1' }) });
  return { status: res.status, body: await res.json() };
}

describe('AI item removal', () => {
  it('leaves the owner\'s items alone for a contributor', async () => {
    const { status, body } = await ask('helper');
    expect(status).toBe(200);
    expect(removed).toEqual(['helpers']);
    expect(body.items).toHaveLength(2);
  });
  it('proposes removing what the owner asks for, and deletes nothing', async () => {
    await ask('boss');
    expect(removed).toEqual(['owners', 'helpers']);
  });
});

describe('AI item review', () => {
  it('adds nothing as accepted, not even what was asked for by name', async () => {
    db.reply = { add: [{ description: 'Radiator', unit: 'db', basis: 'count', rate: 1, explicit: true }] };
    await ask('boss');
    expect(added).toHaveLength(1);
    expect(added[0].is_confirmed).toBe(false);
  });
});
