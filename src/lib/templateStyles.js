export const ENTRY_TYPE_COLOR = {
  material:  { bg: '#1A4E28', fg: '#D4F0DC' },
  labour:    { bg: '#0D336E', fg: '#D0E6FF' },
  equipment: { bg: '#6E2E0A', fg: '#FFE0C8' },
  transport: { bg: '#50167A', fg: '#EDD8FF' },
  other:     { bg: '#303030', fg: '#E8E8E8' },
};

export const ENTRY_TYPE_TKEY = {
  material:  'entryTypeMaterial',
  labour:    'entryTypeLabour',
  equipment: 'entryTypeEquipment',
  transport: 'entryTypeTransport',
  other:     'entryTypeOther',
};

export const FORMULA_TKEY = {
  area:      'formulaArea',
  perimeter: 'formulaPerimeter',
  wall_area: 'formulaWallArea',
  fixed:     'formulaFixed',
};

export const FORMULA_COLOR = {
  area:      { bg: '#0A4E42', fg: '#C8F0EA' },
  perimeter: { bg: '#52360A', fg: '#FFE8BC' },
  wall_area: { bg: '#330A54', fg: '#EDD8FF' },
  fixed:     { bg: '#252535', fg: '#DCDCF0' },
};

export const TYPE_META_FORM = {
  labour:   { bg: '#fff7ed', fg: '#c2410c', border: '#fed7aa', dark: '#7c2d12' },
  material: { bg: '#eff6ff', fg: '#1d4ed8', border: '#bfdbfe', dark: '#1e3a8a' },
  other:    { bg: '#f1f5f9', fg: '#475569', border: '#cbd5e1', dark: '#1e293b' },
};

export const TRADE_LABEL_KEY = {
  'burkoló': 'tradeBurkolo', 'festő': 'tradeFesto', 'gipszkartonos': 'tradeGipszkartonos', 'kőműves': 'tradeKomuves',
  'vízszerelő': 'tradeVizszerelo', 'villanyszerelő': 'tradeVillanyszerelo', 'ács': 'tradeAcs', 'általános': 'tradeAltalanos',
};

export const ENTRY_TYPE_LABEL_KEY = { labour: 'typeLabour', material: 'typeMaterial', other: 'typeFee' };

export const ALL_UNITS = ['m²', 'm', 'fm', 'db', 'kg', 'l', 'zsák', 'h', 'nap', 'm³'];
