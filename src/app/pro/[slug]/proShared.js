export function contrastFor(rgbString) {
  const [r, g, b] = (rgbString || '249,115,22').split(',').map(Number);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? '#0f172a' : '#ffffff';
}

export const C = {
  dark:    '#0a0f1a',
  accent:  '#f97316',
  white:   '#ffffff',
  offWhite:'#f8fafc',
  slate:   '#f1f5f9',
  border:  '#e2e8f0',
  text:    '#0f172a',
  muted:   '#64748b',
  light:   '#94a3b8',
};
