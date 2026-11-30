/**
 * Normalization maps: category taxonomy, unit standardization, brand tier.
 */

const CATEGORY_MAP = [
  // Check order matters — more specific matches first
  ['cement', 'alapanyag'],     ['beton', 'alapanyag'],     ['habarcs', 'alapanyag'],
  ['esztrich', 'alapanyag'],   ['esztrich', 'alapanyag'],  ['mész', 'alapanyag'],
  ['sóder', 'omlesztett'],     ['kavics', 'omlesztett'],   ['homok', 'omlesztett'],
  ['tűzifa', 'omlesztett'],    ['murva', 'omlesztett'],
  ['tégla', 'falazoanyag'],    ['ytong', 'falazoanyag'],   ['porotherm', 'falazoanyag'],
  ['zsalukő', 'falazoanyag'],  ['viablokk', 'falazoanyag'],['áthidaló', 'falazoanyag'],
  ['falazó', 'falazoanyag'],
  ['gipszkarton', 'gipszkarton'],['profil cw', 'gipszkarton'],['uw profil', 'gipszkarton'],
  ['cd profil', 'gipszkarton'],
  ['eps', 'szigeteles'],       ['kőzetgyapot', 'szigeteles'],['xps', 'szigeteles'],
  ['üveggyapot', 'szigeteles'],['pir ', 'szigeteles'],     ['hőszigete', 'szigeteles'],
  ['csempe', 'burkolat'],      ['greslap', 'burkolat'],    ['járólap', 'burkolat'],
  ['térkő', 'burkolat'],       ['parketta', 'burkolat'],   ['laminált', 'burkolat'],
  ['gerenda', 'faanyag'],      ['fűrészáru', 'faanyag'],   ['osb', 'faanyag'],
  ['tetőléc', 'faanyag'],      ['deszka', 'faanyag'],      ['faanyag', 'faanyag'],
  ['fenyő', 'faanyag'],
  ['betonacél', 'acel'],       ['zártszelvény', 'acel'],   ['u-acél', 'acel'],
  ['ipe', 'acel'],             ['laposacél', 'acel'],      ['drótfonat', 'acel'],
  ['acél', 'acel'],            ['vasanyag', 'acel'],
  ['falfesték', 'festek'],     ['homlokzatfesték', 'festek'],['lazúr', 'festek'],
  ['festék', 'festek'],
  ['vakolat', 'vakolat'],      ['glett', 'vakolat'],
  ['csemperagasztó', 'ragaszto'],['eps ragasztó', 'ragaszto'],['ragasztó', 'ragaszto'],
  ['cső', 'vizszereles'],      ['idom', 'vizszereles'],    ['szelep', 'vizszereles'],
  ['csaptelep', 'csaptelep'],  ['csap', 'csaptelep'],
  ['wc', 'szaniter'],          ['mosdó', 'szaniter'],      ['kád', 'szaniter'],
  ['zuhany', 'szaniter'],
  ['kazán', 'futes'],          ['radiátor', 'futes'],      ['padlófűtés', 'futes'],
  ['fan-coil', 'futes'],       ['fűtés', 'futes'],
  ['bojler', 'bojler'],        ['vízmelegítő', 'bojler'],
  ['hőszivattyú', 'hoszivattyú'],
  ['kábel', 'villany'],        ['kapcsoló', 'villany'],    ['aljzat', 'villany'],
  ['kismegszakító', 'villany'],['kábelcsatorna', 'villany'],['villany', 'villany'],
  ['ereszcsatorna', 'ereszcsatorna'],['lefolyócső', 'ereszcsatorna'],
  ['tetőcserép', 'tetofedes'], ['fólia', 'tetofedes'],     ['bitumenes', 'tetofedes'],
  ['tető', 'tetofedes'],
  ['térkő', 'kertepites'],     ['kerítéskő', 'kertepites'],['járdalap', 'kertepites'],
];

export function normalizeCategory(categoryRaw) {
  if (!categoryRaw) return 'egyeb';
  const lower = categoryRaw.toLowerCase();
  for (const [keyword, slug] of CATEGORY_MAP) {
    if (lower.includes(keyword)) return slug;
  }
  return 'egyeb';
}

const UNIT_MAP = {
  'm2': 'm2', 'm²': 'm2', 'm 2': 'm2',
  'db': 'db', 'darab': 'db',
  'zsák': 'zsak', 'zsak': 'zsak', 'zs': 'zsak',
  'fm': 'fm', 'folyóméter': 'fm', 'folyóm': 'fm',
  'm3': 'm3', 'm³': 'm3',
  't': 'T', 'tonna': 'T',
  'q': 'q', 'mázsa': 'q',
  'kg': 'kg', 'kilogramm': 'kg',
  'tek': 'tek', 'tekercs': 'tek',
  'tábla': 'tabla', 'tabla': 'tabla',
  'szál': 'szal', 'szal': 'szal',
  'karton': 'karton', 'csomag': 'csomag',
  'db/cs': 'db',
  'vödör': 'vodor', 'vdr': 'vodor',
  'l': 'L', 'liter': 'L',
  'm': 'm',
};

export function normalizeUnit(raw) {
  if (!raw) return 'db';
  const clean = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (UNIT_MAP[clean]) return UNIT_MAP[clean];
  for (const [k, v] of Object.entries(UNIT_MAP)) {
    if (clean.includes(k)) return v;
  }
  return clean || 'db';
}

const PREMIUM_BRANDS = new Set([
  'knauf', 'rigips', 'hansgrohe', 'grohe', 'bosch', 'viessmann', 'vaillant',
  'wienerberger', 'porotherm', 'baumit', 'mapei', 'rockwool', 'velux',
  'bramac', 'tondach', 'creaton', 'geberit', 'roca', 'duravit', 'jika',
  'isover', 'ursa', 'austrotherm', 'bachl', 'masterplast', 'dörken',
]);

const STANDARD_BRANDS = new Set([
  'poli-farbe', 'polifarbe', 'leier', 'galeco', 'colorferr', 'mofém', 'weber',
  'sakret', 'cemix', 'héra', 'dulux', 'trilak', 'supralux', 'sadolin',
  'belinka', 'caparol', 'ceresit', 'ytong', 'xella', 'silka',
  'viko', 'schneider', 'legrand', 'tracon', 'menlo', 'pipelife',
]);

export function normalizeBrandTier(brand) {
  if (!brand) return null;
  const lower = brand.toLowerCase();
  for (const b of PREMIUM_BRANDS) {
    if (lower.includes(b)) return 'premium';
  }
  for (const b of STANDARD_BRANDS) {
    if (lower.includes(b)) return 'standard';
  }
  return 'budget';
}
