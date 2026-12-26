// Every text field in the app has a length limit. A new field without one fails here.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { LIMIT } from '../../src/lib/textLimits';
import { MAX_USER_TEXT } from '../../src/lib/promptGuard';

// Passwords are left alone: cutting one off would lock its owner out
const EXEMPT = /type=["{']*(number|checkbox|radio|file|date|time|datetime-local|hidden|range|color|month|submit|password)\b|readOnly|inputMode=["'](numeric|decimal)/;

/** The opening <input> and <textarea> tags of a source file, with their attributes. */
function fieldTags(source) {
  return [...source.matchAll(/<(input|textarea)\b/g)].map(({ index }) => {
    let depth = 0, quote = null, i = index + 1;
    for (; i < source.length; i++) {
      const c = source[i];
      if (quote) { if (c === quote) quote = null; }
      else if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    return { tag: source.slice(index, i + 1), line: source.slice(0, index).split('\n').length };
  });
}

const files = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? files(full) : /\.jsx?$/.test(entry.name) ? [full] : [];
});

describe('text field limits', () => {
  it('every input and textarea has a maxLength', () => {
    const missing = files('src').flatMap(file => fieldTags(readFileSync(file, 'utf8'))
      .filter(({ tag }) => !tag.includes('maxLength') && !EXEMPT.test(tag))
      .map(({ line }) => `${file}:${line}`));
    expect(missing).toEqual([]);
  });
  it('allows AI text areas as much as the AI reads', () => {
    expect(LIMIT.prompt).toBe(MAX_USER_TEXT);
    expect(LIMIT.name).toBeLessThan(LIMIT.text);
  });
});
