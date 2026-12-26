export function formatHUF(n) {
  if (!n) return '—';
  return n.toLocaleString('hu-HU') + ' Ft';
}
