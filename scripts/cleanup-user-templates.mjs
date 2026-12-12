/**
 * Cleanup script: removes all template-related data for a given user email.
 *
 * Deletes (in order):
 *   1. template_usage_events  (by owner_id)
 *   2. uploaded_quotes         (by owner_id — cascades embeddings, structured_items)
 *      └─ R2 original files   (using r2_key stored on each row)
 *   3. templates               (non-platform, by owner_id — cascades template_entries)
 *
 * Usage:
 *   node scripts/cleanup-user-templates.mjs nikos.mpakaris@mppm-consulting.com
 *
 * Dry-run (no deletes, just shows counts):
 *   DRY_RUN=1 node scripts/cleanup-user-templates.mjs nikos.mpakaris@mppm-consulting.com
 */

import { createClient } from '@supabase/supabase-js';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// ── Load env from .env.local ─────────────────────────────────────────────────
const envPath = resolve(process.cwd(), '.env.local');
const envLines = readFileSync(envPath, 'utf8').split('\n');
for (const line of envLines) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
}

const EMAIL   = process.argv[2];
const DRY_RUN = process.env.DRY_RUN === '1';

if (!EMAIL) {
  console.error('Usage: node scripts/cleanup-user-templates.mjs <email>');
  process.exit(1);
}

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const r2 = new S3Client({
  region:   'auto',
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId:     process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

async function deleteR2(key) {
  await r2.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key }));
}

// ── Main ─────────────────────────────────────────────────────────────────────

console.log(`\n${'─'.repeat(60)}`);
console.log(`Target:  ${EMAIL}`);
console.log(`Mode:    ${DRY_RUN ? '🔍 DRY RUN (no deletes)' : '🗑  LIVE DELETE'}`);
console.log('─'.repeat(60));

// 1. Resolve user ID
const { data: users, error: userErr } = await admin.auth.admin.listUsers();
if (userErr) { console.error('Could not list users:', userErr.message); process.exit(1); }

const target = users.users.find(u => u.email === EMAIL);
if (!target) { console.error(`User not found: ${EMAIL}`); process.exit(1); }

const userId = target.id;
console.log(`\nUser ID: ${userId}\n`);

// ── 1. template_usage_events ─────────────────────────────────────────────────
{
  const { data, error } = await admin.from('template_usage_events')
    .select('id').eq('owner_id', userId);
  if (error && !error.message.includes('does not exist')) {
    console.error('template_usage_events fetch error:', error.message);
  } else {
    const count = data?.length ?? 0;
    console.log(`template_usage_events : ${count} row(s)`);
    if (!DRY_RUN && count > 0) {
      const { error: delErr } = await admin.from('template_usage_events').delete().eq('owner_id', userId);
      if (delErr) console.error('  ✗ delete failed:', delErr.message);
      else        console.log('  ✓ deleted');
    }
  }
}

// ── 2. uploaded_quotes + R2 files ────────────────────────────────────────────
{
  const { data, error } = await admin.from('uploaded_quotes')
    .select('id, file_name, r2_key').eq('owner_id', userId);
  if (error) {
    console.error('uploaded_quotes fetch error:', error.message);
  } else {
    const count = data?.length ?? 0;
    console.log(`uploaded_quotes       : ${count} row(s)`);

    const withR2 = (data || []).filter(r => r.r2_key);
    console.log(`  ├─ R2 objects       : ${withR2.length}`);

    if (!DRY_RUN) {
      // Delete R2 files first
      let r2Ok = 0, r2Fail = 0;
      for (const row of withR2) {
        try {
          await deleteR2(row.r2_key);
          r2Ok++;
        } catch (err) {
          console.error(`  ✗ R2 delete failed for ${row.r2_key}:`, err.message);
          r2Fail++;
        }
      }
      if (withR2.length > 0) console.log(`  ├─ R2 deleted: ${r2Ok} ok, ${r2Fail} failed`);

      if (count > 0) {
        const { error: delErr } = await admin.from('uploaded_quotes').delete().eq('owner_id', userId);
        if (delErr) console.error('  ✗ DB delete failed:', delErr.message);
        else        console.log('  ✓ DB rows deleted (content, embeddings, structured_items)');
      }
    }
  }
}

// ── 3. templates (non-platform) + template_entries (cascade) ─────────────────
{
  const { data, error } = await admin.from('templates')
    .select('id, name, trade, source').eq('owner_id', userId).eq('is_platform', false);
  if (error) {
    console.error('templates fetch error:', error.message);
  } else {
    const count = data?.length ?? 0;
    console.log(`templates             : ${count} row(s)`);
    if (count > 0) {
      data.forEach(t => console.log(`  ├─ [${t.source ?? 'manual'}] ${t.trade ?? '—'} · ${t.name}`));
    }

    if (!DRY_RUN && count > 0) {
      // template_entries cascade-delete with template (FK ON DELETE CASCADE)
      const { error: delErr } = await admin.from('templates')
        .delete().eq('owner_id', userId).eq('is_platform', false);
      if (delErr) console.error('  ✗ delete failed:', delErr.message);
      else        console.log('  ✓ deleted (template_entries cascade)');
    }
  }
}

console.log(`\n${'─'.repeat(60)}`);
console.log(DRY_RUN ? 'Dry run complete — nothing was deleted.' : 'Cleanup complete.');
console.log('─'.repeat(60) + '\n');
