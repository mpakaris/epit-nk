// Stored drawings keep the size of the canvas they were first drawn on, so phones and desktops
// differ. A drawing is only ever scaled as a whole, never stretched.
const NS = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';

export const svgInner = s => s?.match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1] ?? '';

/** @returns {{ width: number, height: number } | null} coordinate size of the outer <svg> */
export function svgSize(svg) {
  const open = svg?.match(/<svg[^>]*>/)?.[0];
  if (!open) return null;
  const box = open.match(/\sviewBox="([^"]+)"/)?.[1].trim().split(/[\s,]+/).map(Number);
  const [width, height] = box
    ? box.slice(2)
    : ['width', 'height'].map(a => Number(open.match(new RegExp(`\\s${a}="([\\d.]+)(?:px)?"`))?.[1]));
  return width > 0 && height > 0 ? { width, height } : null;
}

/**
 * Adds the strokes of `newSvg` to `oldSvg`. The result keeps the old drawing's size; the new
 * strokes are scaled from their canvas into it.
 */
export function mergeDrawing(oldSvg, newSvg) {
  const to = svgSize(oldSvg) || svgSize(newSvg);
  const from = svgSize(newSvg) || to;
  if (!to) return newSvg;
  const size = `width="${to.width}" height="${to.height}"`;
  return `<svg ${NS} ${size} viewBox="0 0 ${to.width} ${to.height}">${svgInner(oldSvg)}`
    + `<svg x="0" y="0" ${size} viewBox="0 0 ${from.width} ${from.height}">${svgInner(newSvg)}</svg></svg>`;
}
