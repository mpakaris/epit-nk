// A drawing is edited on screens of any shape: phones and desktops differ. The pad always fills
// the screen and shows the saved drawing fitted and centred inside it (SVG "meet"), so it is only
// ever scaled as a whole, never stretched. Saving maps the new strokes back into the drawing.
const NS = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';
const STROKE_PAD = 10;

export const svgInner = s => s?.match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1] ?? '';

/** @returns {{ x: number, y: number, width: number, height: number } | null} box of the outer <svg> */
export function svgBox(svg) {
  const open = svg?.match(/<svg[^>]*>/)?.[0];
  if (!open) return null;
  const view = open.match(/\sviewBox="([^"]+)"/)?.[1].trim().split(/[\s,]+/).map(Number);
  const [x, y, width, height] = view
    ?? [0, 0, ...['width', 'height'].map(a => Number(open.match(new RegExp(`\\s${a}="([\\d.]+)(?:px)?"`))?.[1]))];
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

/** Points of the strokes: every pair in a path (M and C commands only) and every dot. */
function strokePoints(inner) {
  const points = [];
  for (const [, d] of inner.matchAll(/<path\b[^>]*?\sd="([^"]*)"/g)) {
    const n = d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) ?? [];
    for (let i = 0; i + 1 < n.length; i += 2) points.push([n[i], n[i + 1]]);
  }
  for (const [tag] of inner.matchAll(/<circle\b[^>]*>/g)) {
    points.push(['cx', 'cy'].map(a => Number(tag.match(new RegExp(`\\s${a}="([^"]+)"`))?.[1])));
  }
  return points;
}

/**
 * Adds the strokes of `newSvg`, drawn on a pad that showed `oldSvg` fitted and centred.
 * The drawing keeps its size unless something was drawn outside it; then it grows to fit.
 */
export function mergeDrawing(oldSvg, newSvg) {
  const old = svgBox(oldSvg);
  const pad = svgBox(newSvg);
  if (!old || !pad) return newSvg;

  const scale = Math.min(pad.width / old.width, pad.height / old.height);
  const dx = old.x - (pad.width - old.width * scale) / 2 / scale;
  const dy = old.y - (pad.height - old.height * scale) / 2 / scale;

  const added = svgInner(newSvg);
  let [left, top, right, bottom] = [old.x, old.y, old.x + old.width, old.y + old.height];
  for (const [px, py] of strokePoints(added)) {
    const x = dx + px / scale, y = dy + py / scale;
    const m = STROKE_PAD / scale;
    // The margin counts only for strokes that already leave the drawing.
    if (x < old.x) left = Math.min(left, x - m);
    if (y < old.y) top = Math.min(top, y - m);
    if (x > old.x + old.width) right = Math.max(right, x + m);
    if (y > old.y + old.height) bottom = Math.max(bottom, y + m);
  }
  const r = v => Math.round(v * 1000) / 1000;
  const [w, h] = [r(right - left), r(bottom - top)];

  return `<svg ${NS} width="${w}" height="${h}" viewBox="${r(left)} ${r(top)} ${w} ${h}">${svgInner(oldSvg)}`
    + `<g transform="translate(${r(dx)} ${r(dy)}) scale(${r(1 / scale)})">${added}</g></svg>`;
}
