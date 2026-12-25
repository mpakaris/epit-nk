// Guards for the security rules in CLAUDE.md (R19). Reads source files only: no database.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir, ext) => readdirSync(dir, { recursive: true })
  .filter(f => ext.test(f))
  .map(f => join(dir, f));
const source = files('src', /\.(js|jsx)$/);
const offenders = (list, test) => list.filter(f => test(readFileSync(f, 'utf8'), f));

describe('security rules', () => {
  it('inserts no raw HTML (only the root layout may)', () => {
    expect(offenders(source, (s, f) =>
      f !== join('src', 'app', 'layout.js') && /dangerouslySetInnerHTML\s*=|\.innerHTML\s*=/.test(s))).toEqual([]);
  });

  it('has no password written into the code', () => {
    const literal = /(password|tempPass)\w*\]?\s*(=|:|=\s*useState\()\s*['"`](?=[^'"`\s]*\d)[^'"`\s]{6,}['"`]/i;
    expect(offenders(source, s => literal.test(s))).toEqual([]);
  });

  it('enables RLS in every migration that creates a table (from 221 on)', () => {
    const newer = files('supabase/migrations', /\.sql$/).filter(f => Number(f.match(/(\d+)_/)?.[1]) > 221);
    const missing = newer.flatMap(f => {
      const sql = readFileSync(f, 'utf8').replace(/--.*$/gm, '');
      return [...sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?(\w+)/gi)]
        .map(m => m[1])
        .filter(t => !new RegExp(`alter\\s+table\\s+(?:public\\.)?"?${t}"?\\s+enable\\s+row\\s+level`, 'i').test(sql))
        .map(t => `${f}: ${t}`);
    });
    expect(missing).toEqual([]);
  });
});
