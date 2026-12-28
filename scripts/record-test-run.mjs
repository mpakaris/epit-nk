// Saves a test run for /superadmin/tests. Reads the database keys from .env.local.
//   npm run test:record                          runs the unit tests and saves the result
//   npm run test:record -- e2e results.json      saves an end-to-end run
// Options: --live (the run was against the live site), --note "text".
// results.json: { "REL-01": { "status": "pass", "note": "" }, ... } or the tracker's export, one {id, data} per line.
import { execFileSync, spawnSync } from 'child_process';
import { readFileSync, rmSync } from 'fs';
import { createHash } from 'crypto';
import { tmpdir } from 'os';
import { join } from 'path';
import { createClient } from '@supabase/supabase-js';
import { totalsOf, e2eResults, unitResults, expiredRuns } from '../src/lib/testRuns.js';

const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const args = process.argv.slice(2);
const kind = args.find(a => a === 'e2e') || 'unit';
const note = args.includes('--note') ? args[args.indexOf('--note') + 1] : null;
const env = Object.fromEntries(readFileSync(join(root, '.env.local'), 'utf8')
  .split('\n').map(l => l.match(/^([^#=]+)=(.*)$/)).filter(Boolean)
  .map(m => [m[1].trim(), m[2].trim().replace(/^["']|["']$/g, '')]));
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
let sourceKey = null;
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

function e2e() {
  const file = args[args.indexOf('e2e') + 1];
  if (!file) throw new Error('Name the results file: npm run test:record -- e2e results.json');
  const text = readFileSync(file, 'utf8');
  sourceKey = createHash('sha256').update(text).digest('hex');
  let results;
  try { results = JSON.parse(text); } catch {
    results = Object.fromEntries(text.split('\n').filter(l => l.includes('{'))
      .map(l => JSON.parse(l.slice(l.indexOf('{')))).map(d => [d.id, d.data]));
  }
  const cases = JSON.parse(readFileSync(join(root, 'docs/testing/cases.json'), 'utf8'));
  const unknown = Object.keys(results).filter(id => !cases.some(c => c.id === id));
  if (unknown.length) console.warn(`Not in cases.json, left out: ${unknown.join(', ')}`);
  return e2eResults(cases, results);
}

function unit() {
  const out = join(tmpdir(), `epitek-unit-${process.pid}.json`);
  // Only the unit config: the default one deletes database records
  spawnSync('npx', ['vitest', 'run', '--config', 'vitest.unit.config.mjs', '--reporter=json', `--outputFile=${out}`], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  const report = JSON.parse(readFileSync(out, 'utf8'));
  rmSync(out);
  return unitResults(report, root);
}

const results = kind === 'e2e' ? e2e() : unit();
if (!results.length) throw new Error('No results: nothing saved.');
const run = must(await db.from('test_runs').insert({
  kind,
  commit_sha: git('rev-parse', '--short', 'HEAD'),
  branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
  dirty: git('status', '--porcelain', '--untracked-files=no') !== '',
  app_version: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version,
  environment: args.includes('--live') ? 'live' : 'local',
  note,
  totals: totalsOf(results),
  source_key: sourceKey,
}).select('id, number').single());

const { error } = await db.from('test_results').insert(results.map((r, position) => ({ ...r, position, run_id: run.id })));
if (error) {
  // A run without its results would read as all clear
  await db.from('test_runs').delete().eq('id', run.id);
  throw new Error(error.message);
}
must(await db.from('test_runs').update({ completed_at: new Date().toISOString() }).eq('id', run.id));

const old = expiredRuns(must(await db.from('test_runs').select('id, kind, run_at')));
if (old.length) must(await db.from('test_runs').delete().in('id', old));

console.log(`Saved run #${run.number} (${kind}):`, totalsOf(results), old.length ? `Removed ${old.length} old run(s).` : '');
