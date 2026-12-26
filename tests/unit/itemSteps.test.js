import { describe, it, expect } from 'vitest';
import { cleanSteps, stepsColumn, noteAndSteps, MAX_STEPS } from '@/lib/itemSteps';

describe('item steps', () => {
  it('trims, drops empty lines and caps the list', () => {
    expect(cleanSteps([' Hálózás ', '', null, 'x'.repeat(200)])).toEqual(['Hálózás', 'x'.repeat(80)]);
    expect(cleanSteps(Array(50).fill('a'))).toHaveLength(MAX_STEPS);
    expect(cleanSteps('not a list')).toEqual([]);
  });
  it('names the column only when there are steps', () => {
    expect(stepsColumn([])).toEqual({});
    expect(stepsColumn(['a'])).toEqual({ steps: ['a'] });
  });
});

describe('noteAndSteps', () => {
  it('reads sub-items stored in the note, and prefers the column', () => {
    expect(noteAndSteps({ notes: '15 cm\n· a\n· b' })).toEqual({ note: '15 cm', steps: ['a', 'b'], legacy: true });
    expect(noteAndSteps({ notes: 'x', steps: ['c'] })).toEqual({ note: 'x', steps: ['c'], legacy: false });
    expect(noteAndSteps(null)).toEqual({ note: '', steps: [], legacy: false });
  });
});
