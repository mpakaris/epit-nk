// Guards for the security rules in CLAUDE.md (R19). Reads source files only: no database.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';

const files = (dir, ext) => readdirSync(dir, { recursive: true })
  .filter(f => ext.test(f))
  .map(f => join(dir, f));
const source = files('src', /\.(js|jsx)$/);
const offenders = (list, test) => list.filter(f => test(readFileSync(f, 'utf8'), f));
// The landing page is fixed markup with our own text, inserted as HTML. The second test keeps data out of it.
const STATIC_MARKUP = join('src', 'components', 'landing') + sep;

describe('security rules', () => {
  it('inserts no raw HTML (only the root layout, the static landing page and escaped JSON-LD may)', () => {
    expect(offenders(source, (s, f) =>
      f !== join('src', 'app', 'layout.js') && f !== join('src', 'components', 'JsonLd.jsx') && !f.startsWith(STATIC_MARKUP) && /dangerouslySetInnerHTML\s*=|\.(inner|outer)HTML\s*\+?=|insertAdjacentHTML|document\.write\(/.test(s))).toEqual([]);
  });

  it('lets no data into the static landing page', () => {
    const reads = /\bfetch\(|apiFetch|fetchJson|useApp|supabase|useSearchParams|useParams|location\.(search|hash|href)|document\.cookie|localStorage|sessionStorage|postMessage/;
    expect(offenders(source.filter(f => f.startsWith(STATIC_MARKUP)), s => reads.test(s))).toEqual([]);
  });

  it('imports nothing that could carry data into the static landing page', () => {
    const allowed = ['react', '@/lib/consent', '@/lib/landingI18n', '@/lib/landing/localize', '@/lib/prices'];
    const imports = f => [...readFileSync(f, 'utf8').matchAll(/^import (?:[^'\n]*? from )?'([^']+)';/gm)].map(m => m[1]);
    const foreign = (list, ok) => list.flatMap(f => imports(f).filter(i => !ok(i)).map(i => `${f}: ${i}`));
    const local = i => i.startsWith('.');
    expect(foreign(source.filter(f => f.startsWith(STATIC_MARKUP)), i => local(i) || allowed.includes(i))).toEqual([]);
    expect(foreign(source.filter(f => f.startsWith(join('src', 'lib', 'landing') + sep)), local)).toEqual([]);
    // the only values that come in from outside
    const read = f => readFileSync(join(STATIC_MARKUP, f), 'utf8');
    expect(read('LandingRedesign.jsx')).toContain('function LandingRedesign({ locale, onLocale, onAuth })');
    expect(read(join('markup', 'index.js'))).toContain('function landingHtml({ locale, cookieLabel })');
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

  // A server page reading with full rights must know who is asking: /naplo/<id> once showed client details to anyone.
  it('lets no page read with the admin client before checking the session', () => {
    const pages = source.filter(f => /(^|[\\/])(page|layout)\.jsx?$/.test(f) && f.startsWith(join('src', 'app') + sep));
    expect(offenders(pages, s => {
      const read = s.indexOf('createAdminClient(');
      return read >= 0 && !s.slice(0, read).includes('auth.getUser(');
    })).toEqual([]);
  });
});
