// Number, date and colour formatting of the AI usage log.
export function fmtTs(ts) {
  if (!ts) return '–';
  return new Date(ts).toLocaleString('en-GB', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

export function fmtCost(micro) {
  if (!micro) return '$0.000';
  const usd = micro / 1_000_000;
  if (usd < 0.001) return '< $0.001';
  return `$${usd.toFixed(4)}`;
}

export function fmtTokens(n) {
  if (!n) return '–';
  return n.toLocaleString('en');
}

export function fmtNum(n) {
  if (!n) return '0';
  return n.toLocaleString('en');
}

export const PROVIDER_COLOR = {
  openai:     { bg: '#E8F5E9', color: '#1B5E20' },
  elevenlabs: { bg: '#FFF3E0', color: '#E65100' },
};

export const SOURCE_COLOR = {
  web:       { bg: '#EDE9FE', color: '#5B21B6' },
  whatsapp:  { bg: '#E8F5E9', color: '#1B5E20' },
};
