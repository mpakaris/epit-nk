export const TRADE_ORDER = [
  'burkoló', 'festő', 'gipszkartonos', 'kőműves',
  'vízszerelő', 'fűtésszerelő', 'gázszerelő', 'villanyszerelő',
  'ács', 'parkettás', 'általános',
];

export const TRADE_COLOR = {
  'burkoló':        { bg: '#C2410C', fg: '#fff' },  // orange-700
  'festő':          { bg: '#7E22CE', fg: '#fff' },  // purple-700
  'gipszkartonos':  { bg: '#1D4ED8', fg: '#fff' },  // blue-700
  'kőműves':        { bg: '#B91C1C', fg: '#fff' },  // red-700
  'vízszerelő':     { bg: '#0369A1', fg: '#fff' },  // sky-700
  'villanyszerelő': { bg: '#B45309', fg: '#fff' },  // amber-700
  'ács':            { bg: '#15803D', fg: '#fff' },  // green-700
  'fűtésszerelő':  { bg: '#0F766E', fg: '#fff' },  // teal-700
  'gázszerelő':    { bg: '#4338CA', fg: '#fff' },  // indigo-700
  'parkettás':     { bg: '#92400E', fg: '#fff' },  // brown/amber-800
  'általános':      { bg: '#374151', fg: '#fff' },  // gray-700
};

export function sectionTint(hex, alpha = 0.1) {
  const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export const HEADER_BG = '#15181E';

export const FLD = {
  height: 56, border: 0, borderRadius: 18, background: '#fff', padding: '0 16px',
  fontSize: 17, fontWeight: 500, color: '#0E1116',
  boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 8px 16px -12px rgba(14,17,22,0.4)',
  width: '100%', boxSizing: 'border-box', outline: 'none',
  fontFamily: "'Plus Jakarta Sans', sans-serif",
};
