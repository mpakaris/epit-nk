import { describe, it, expect } from 'vitest';
import { mergeDrawing, svgBox } from '../../src/lib/drawing';

const phone = '<svg viewBox="0 0 360 640" width="360" height="640"><path id="a" d="M 10,10"/></svg>';
const desktopPad = d => `<svg viewBox="0 0 1600 900" width="1600" height="900"><path d="${d}"/></svg>`;
const phonePad = d => `<svg viewBox="0 0 360 640" width="360" height="640"><path d="${d}"/></svg>`;

describe('drawing sizes', () => {
  it('reads the box', () => {
    expect(svgBox(phone)).toEqual({ x: 0, y: 0, width: 360, height: 640 });
    expect(svgBox('<svg width="800" height="760"></svg>')).toEqual({ x: 0, y: 0, width: 800, height: 760 });
    expect(svgBox('<svg width="100%" height="100%"></svg>')).toBeNull();
  });
  it('maps a point drawn on a wider pad back into the drawing', () => {
    // 360x640 fitted into 1600x900: scale 1.40625, centred with 546.875 at the sides.
    const merged = mergeDrawing(phone, desktopPad('M 800,450'));
    expect(merged).toContain('<g transform="translate(-388.889 0) scale(0.711)">');
    expect(svgBox(merged)).toEqual({ x: 0, y: 0, width: 360, height: 640 });
  });
  it('grows when something is drawn beside the drawing, without stretching it', () => {
    const merged = mergeDrawing(phone, desktopPad('M 100,450 C 100,450 100,450 100,450'));
    const box = svgBox(merged);
    expect(box.x).toBeLessThan(-300);
    expect(box.x + box.width).toBe(360);
    expect(box.height).toBe(640);
  });
  it('keeps its size over repeated edits on the same screen', () => {
    const twice = mergeDrawing(mergeDrawing(phone, phonePad('M 5,5')), phonePad('M 300,600'));
    expect(svgBox(twice)).toEqual({ x: 0, y: 0, width: 360, height: 640 });
    expect(twice.match(/<path /g)).toHaveLength(3);
  });
});
