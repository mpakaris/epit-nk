/**
 * Shows what the last generate_templates_from_quotes call produced.
 * Reads from wa_ai_usage response_text (first 4000 chars stored).
 *
 * Usage: node scripts/check-last-generation.mjs [email]
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const envLines = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8').split('\n');
for (const line of envLines) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
}

const EMAIL = process.argv[2];
const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

let userId = null;
if (EMAIL) {
  const { data: users } = await admin.auth.admin.listUsers();
  const u = users?.users?.find(u => u.email === EMAIL);
  if (!u) { console.error('User not found:', EMAIL); process.exit(1); }
  userId = u.id;
}

// Fetch last generate call
let q = admin.from('wa_ai_usage')
  .select('created_at, user_id, tokens_in, tokens_out, cost_usd_micro, prompt_text, response_text')
  .eq('call_type', 'generate_templates_from_quotes')
  .order('created_at', { ascending: false })
  .limit(1);
if (userId) q = q.eq('user_id', userId);
const { data: rows } = await q;

if (!rows?.length) { console.log('No generate_templates calls found.'); process.exit(0); }

const row = rows[0];
console.log('\n─────────────────────────────────────────────────────');
console.log(`Timestamp : ${new Date(row.created_at).toLocaleString()}`);
console.log(`Tokens    : ${row.tokens_in} in / ${row.tokens_out} out`);
console.log(`Cost      : $${((row.cost_usd_micro || 0) / 1_000_000).toFixed(4)}`);
console.log('─────────────────────────────────────────────────────');

if (row.response_text) {
  // Try to parse as JSON to get structured output
  try {
    const json = JSON.parse(row.response_text.match(/\{[\s\S]*/)?.[0] || row.response_text);
    const templates = json.templates || [];
    console.log(`\n${templates.length} template(s) generated:\n`);
    templates.forEach((t, i) => {
      const badge = t.is_general ? '[ÁLTALÁNOS]' : `[${t.trade || '—'}]`;
      console.log(`${i + 1}. ${badge} ${t.name}`);
      console.log(`   backed_by: ${t.backed_by_count ?? '?'} quotes  |  entries: ${t.entries?.length ?? 0}`);
      console.log(`   ${t.description || ''}`);
      if (t.entries?.length) {
        t.entries.forEach(e => {
          const price = e.suggested_price_huf ? `${e.suggested_price_huf.toLocaleString('hu-HU')} Ft/${e.unit}` : 'ár n/a';
          console.log(`     • ${e.name} (${e.unit}) — ${price}`);
        });
      }
      console.log('');
    });
  } catch {
    console.log('\nRaw response (first 4000 chars):');
    console.log(row.response_text);
  }
} else {
  console.log('No response_text stored.');
}

// Also show what quotes were sent (from prompt_text)
if (row.prompt_text) {
  const quoteHeaders = [...row.prompt_text.matchAll(/=== AJÁNLAT \d+: (.+?) \(/g)].map(m => m[1]);
  if (quoteHeaders.length) {
    console.log('─────────────────────────────────────────────────────');
    console.log(`Input quotes (${quoteHeaders.length} files):`);
    quoteHeaders.forEach((h, i) => console.log(`  ${i + 1}. ${h}`));
  }
}
console.log('─────────────────────────────────────────────────────\n');
