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

export function detectTrades(text) {
  const t = (text || '').toLowerCase();
  return [...new Set(TRADE_KEYWORDS.flatMap(([re, trade]) => (re.test(t) ? [trade] : [])))];
}
