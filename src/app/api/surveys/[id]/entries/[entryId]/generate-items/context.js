import { openaiEmbed } from '@/lib/aiService';

// Construction phase order — matches template_entries.section values
export const PHASES = [
  { key: 'bontas',           label: 'Bontás / eltávolítás' },
  { key: 'terulet_elokezes', label: 'Területvédelem / logisztika' },
  { key: 'aljzat_elokezes',  label: 'Aljzat / felület előkészítés' },
  { key: 'fo_munka',         label: 'Főmunka' },
  { key: 'befejezas',        label: 'Befejezés / szerelvények' },
  { key: 'takaritas',        label: 'Takarítás / hulladékszállítás' },
];

// Map trade keywords → trade slug. Order matters: more specific first.
export const TRADE_KEYWORDS = [
  [/parketta|csiszol|lakkoz|olajoz/,                                 'parkettás'],
  [/csempe|burkolat|padló|járólap|laminált|vinyl|spc|mozaik/,        'burkoló'],
  [/fürd|zuhan|kád|mosdó|wc|csap|szifo|csatorna|vízvezeték|lefolyó/, 'vízszerelő'],
  [/fűtés|kazán|radiátor|bojler|hőmérséklet|termosztat/,             'fűtésszerelő'],
  [/festés|glett|vakolat|meszel|alapoz/,                             'festő'],
  [/gipszkarton|álmennyezet|rigips/,                                  'gipszkartonos'],
  [/kőműves|beton|falazás|téglá|vasbeton|aljzat/,                    'kőműves'],
  [/villany|elektromos|konnekt|kapcsoló|elosztó|biztosít|vezeték/,   'villanyszerelő'],
  [/gáz|gázvezeték|gázkazán/,                                         'gázszerelő'],
  [/ács|tetőszer|szarufá|deszká|gerendá/,                            'ács'],
];

export function detectTrade(text) {
  const t = (text || '').toLowerCase();
  for (const [re, trade] of TRADE_KEYWORDS) {
    if (re.test(t)) return trade;
  }
  return null;
}

export function formatQuoteMatches(matches, label) {
  return matches
    .map(q => {
      const body = q.content
        .replace(/^#.*\n[\s\S]*?---\n\n/, '')
        .replace(/Az árak.*$/m, '')
        .replace(/Tisztelettel.*$/ms, '')
        .trim()
        .slice(0, 600);
      return `${label}: "${q.file_name.replace(/_/g, ' ')}"\n${body}`;
    })
    .join('\n\n---\n\n');
}

export async function fetchPastQuoteContext(admin, userId, queryText) {
  try {
    const { count } = await admin.from('uploaded_quotes')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId);

    const { embedding } = await openaiEmbed({
      text: queryText,
      callType: 'survey_generate_items_context',
      userId,
    });

    if (count) {
      // User has their own quotes — use personal search (highest priority)
      const { data: matches } = await admin.rpc('uploaded_quotes_personal_search', {
        p_owner_id: userId,
        query_embedding: embedding,
        match_count: 3,
      });
      if (matches?.length) return formatQuoteMatches(matches, 'Saját korábbi ajánlatod');
    }

    // No personal quotes — fall back to platform quotes from same trade
    const trade = detectTrade(queryText);
    if (!trade) return '';

    const { data: matches } = await admin.rpc('uploaded_quotes_trade_search', {
      p_trade: trade,
      query_embedding: embedding,
      match_count: 2,
      exclude_owner: userId,
    });
    if (!matches?.length) return '';
    return formatQuoteMatches(matches, `Iparági példa (${trade})`);
  } catch {
    return '';
  }
}

export async function fetchTemplateContext(admin, entryName, entryDescription) {
  try {
    const combined = ((entryName || '') + ' ' + (entryDescription || '')).toLowerCase();

    const trades = [...new Set(
      TRADE_KEYWORDS.flatMap(([re, trade]) => re.test(combined) ? [trade] : [])
    )];

    let queryBuilder = admin.from('templates').select('id, name, trade').eq('is_platform', true).limit(4);

    if (trades.length > 0) {
      queryBuilder = queryBuilder.in('trade', trades);
    } else {
      const words = combined.split(/[\s,–\-\/]+/).filter(w => w.length > 3);
      if (!words.length) return '';
      let found = null;
      for (const word of words.slice(0, 4)) {
        const { data } = await admin.from('templates')
          .select('id, name, trade').eq('is_platform', true)
          .ilike('name', `%${word}%`).limit(3);
        if (data?.length) { found = data; break; }
      }
      if (!found?.length) return '';
      queryBuilder = { _preloaded: found };
    }

    const templates = queryBuilder._preloaded
      ?? (await queryBuilder).data;
    if (!templates?.length) return '';

    // Fetch ALL sections so the AI sees the full construction workflow
    const templateIds = templates.map(t => t.id);
    const { data: entries } = await admin.from('template_entries')
      .select('name, entry_type, unit, section')
      .in('template_id', templateIds)
      .order('sort_order');

    if (!entries?.length) return '';

    // Group entries by phase in construction order
    const byPhase = {};
    for (const e of entries) {
      if (!byPhase[e.section]) byPhase[e.section] = [];
      byPhase[e.section].push(e);
    }

    const lines = [];
    for (const { key, label } of PHASES) {
      const phaseItems = byPhase[key];
      if (!phaseItems?.length) continue;
      lines.push(`  [${label}]`);
      for (const e of phaseItems) {
        lines.push(`  - ${e.name} (${e.entry_type}${e.unit ? ', ' + e.unit : ''})`);
      }
    }

    const tplNames = templates.map(t => t.name).join(' / ');
    return `Iparági sablon munkamenete (${tplNames}):\n${lines.join('\n')}`;
  } catch {
    return '';
  }
}
