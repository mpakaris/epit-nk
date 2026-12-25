import { describe, it, expect } from 'vitest';
import { mergeDrawing, svgSize } from '../../src/lib/drawing';

const phone = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 640" width="360" height="640"><path id="a"/></svg>';
const smaller = '<svg viewBox="0 0 270 480" width="270" height="480" style="width:100%"><path id="b"/></svg>';

describe('drawing sizes', () => {
  it('reads the coordinate size', () => {
    expect(svgSize(phone)).toEqual({ width: 360, height: 640 });
    expect(svgSize('<svg width="800" height="760"></svg>')).toEqual({ width: 800, height: 760 });
    expect(svgSize('<svg width="100%" height="100%"></svg>')).toBeNull();
  });
  it('keeps the original size and scales only the new strokes', () => {
    const merged = mergeDrawing(phone, smaller);
    expect(svgSize(merged)).toEqual({ width: 360, height: 640 });
    expect(merged).toContain('<path id="a"/><svg x="0" y="0" width="360" height="640" viewBox="0 0 270 480"><path id="b"/></svg></svg>');
  });
  it('stays the same size over repeated edits', () => {
    const twice = mergeDrawing(mergeDrawing(phone, smaller), smaller);
    expect(svgSize(twice)).toEqual({ width: 360, height: 640 });
    expect(twice.match(/<path /g)).toHaveLength(3);
  });
});
