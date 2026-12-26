/**
 * What the work generators know besides the description: the user's templates,
 * the default templates and past offers. Work lines only, never materials.
 */
import { openaiEmbed } from '@/lib/aiService';
import { detectTrades } from '@/lib/tradeKeywords';

const MAX_OWN_TEMPLATES = 30;
const MAX_LINES_PER_TEMPLATE = 10;

const isWork = line => line.entry_type !== 'material';
export const priceKey = (name, unit) =>
  `${String(name || '').trim().toLowerCase()}|${String(unit || '').trim().toLowerCase().replace('²', '2')}`;

function describe(template) {
  const lines = (template.template_entries || [])
    .filter(isWork)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .slice(0, MAX_LINES_PER_TEMPLATE)
    .map(e => `  - ${e.name}${e.unit ? ` (${e.unit})` : ''}`);
  return lines.length ? `"${template.name}"\n${lines.join('\n')}` : '';
}

const FIELDS = 'name, trade, source, template_entries(name, entry_type, unit, suggested_price_huf, sort_order)';

/** The user's templates as prompt text, plus their own line prices. */
export async function fetchOwnTemplates(admin, userId) {
  try {
    const { data } = await admin.from('templates')
      .select(FIELDS)
      .eq('owner_id', userId).eq('is_platform', false)
      .order('created_at', { ascending: false })
      .limit(MAX_OWN_TEMPLATES);
    // Saved templates outrank AI suggestions the user has not confirmed
    const templates = [...(data || [])].sort((a, b) => (a.source === 'ai_generated') - (b.source === 'ai_generated'));
    const prices = new Map();
    for (const t of templates) {
      for (const e of t.template_entries || []) {
        const key = priceKey(e.name, e.unit);
        if (isWork(e) && e.suggested_price_huf > 0 && !prices.has(key)) prices.set(key, Number(e.suggested_price_huf));
      }
    }
    return { text: templates.map(describe).filter(Boolean).join('\n'), prices };
  } catch {
    return { text: '', prices: new Map() };
  }
}

export async function fetchDefaultTemplates(admin, text) {
  try {
    const trades = detectTrades(text);
    if (!trades.length) return '';
    const { data } = await admin.from('templates')
      .select(FIELDS)
      .eq('is_platform', true).in('trade', trades).limit(5);
    return (data || []).map(describe).filter(Boolean).join('\n');
  } catch {
    return '';
  }
}

// The user's own offers: their wording, as written
function ownExcerpts(matches) {
  return matches.map(q => String(q.content || '').trim().slice(0, 600)).join('\n---\n');
}

// Other users' offers: only the extracted work lines. The raw text holds their clients' data.
async function otherUsersLines(admin, matches) {
  const { data } = await admin.from('uploaded_quotes')
    .select('structured_items')
    .in('id', matches.map(m => m.id));
  const lines = (data || []).flatMap(q => q.structured_items?.labour_items || [])
    .filter(i => i?.normalized_text)
    .map(i => `- ${i.normalized_text}${i.unit ? ` (${i.unit})` : ''}`);
  return [...new Set(lines)].slice(0, 25).join('\n');
}

export async function fetchPastQuoteContext(admin, userId, text, meta = {}) {
  try {
    const { embedding } = await openaiEmbed({
      input: text.slice(0, 500), callType: 'work_program_context', userId, ...meta,
    });
    const { data: own } = await admin.rpc('uploaded_quotes_personal_search', {
      p_owner_id: userId, query_embedding: embedding, match_count: 2,
    });
    if (own?.length) return `A vállalkozó saját korábbi ajánlatai:\n${ownExcerpts(own)}`;

    const [trade] = detectTrades(text);
    if (!trade) return '';
    const { data: others } = await admin.rpc('uploaded_quotes_trade_search', {
      p_trade: trade, query_embedding: embedding, match_count: 2, exclude_owner: userId,
    });
    if (!others?.length) return '';
    const lines = await otherUsersLines(admin, others);
    return lines ? `Gyakori munkatételek a szakmában:\n${lines}` : '';
  } catch {
    return '';
  }
}
