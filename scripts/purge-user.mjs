/**
 * purge-user.mjs — full wipe of one or more users from DB + R2.
 *
 * Deletes (in dependency order):
 *   R2:  media_items, uploaded_quotes, pre_check_media, website gallery/photos,
 *        survey_media, diary_photos, invoice files, payment item files
 *   DB:  pre_checks, ideas, diary_entries, labour_entries, labour_rates,
 *        projects (cascades invoices, payment_plans, project_members, etc.),
 *        quotes   (cascades sections, entries, drawings, media, comments),
 *        surveys  (cascades entries, items, drawings, media),
 *        clients, templates, uploaded_quotes, template_usage_events,
 *        collectives (owned), collective_members, collective_invitations,
 *        appointments, notifications, threads/messages, ai_usage,
 *        subscriptions, trial_emails, audit_logs, profiles, auth.users
 *
 * Usage:
 *   node scripts/purge-user.mjs user@example.com
 *   node scripts/purge-user.mjs user1@example.com user2@example.com
 *
 * Dry-run (counts only, no deletes):
 *   DRY_RUN=1 node scripts/purge-user.mjs user@example.com
 */

import { createClient } from '@supabase/supabase-js';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// ── Load .env.local ───────────────────────────────────────────────────────────
const envPath = resolve(process.cwd(), '.env.local');
const envLines = readFileSync(envPath, 'utf8').split('\n');
for (const line of envLines) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
}

const EMAILS  = process.argv.slice(2);
const DRY_RUN = process.env.DRY_RUN === '1';

if (!EMAILS.length) {
  console.error('Usage: node scripts/purge-user.mjs <email> [email2 ...]');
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

async function deleteR2Key(key) {
  await r2.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key }));
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function sep(label = '') {
  const line = '─'.repeat(60);
  console.log(label ? `\n${line}\n  ${label}\n${line}` : line);
}

async function countAndDelete(label, table, filter) {
  const { data, error } = await admin.from(table).select('id', { count: 'exact' }).match(filter);
  const count = data?.length ?? 0;
  if (error && !error.message.includes('does not exist')) {
    console.log(`  ⚠  ${label.padEnd(32)} fetch error: ${error.message}`);
    return 0;
  }
  console.log(`  ${String(count).padStart(4)}  ${label}`);
  if (!DRY_RUN && count > 0) {
    const { error: delErr } = await admin.from(table).delete().match(filter);
    if (delErr) console.log(`       ✗ delete failed: ${delErr.message}`);
  }
  return count;
}

// ── Per-user purge ────────────────────────────────────────────────────────────

async function purgeUser(email) {
  sep(`TARGET: ${email}`);
  console.log(`Mode: ${DRY_RUN ? '🔍 DRY RUN' : '🗑  LIVE DELETE'}\n`);

  // Resolve user
  const { data: profile } = await admin
    .from('profiles').select('id, display_name').eq('email', email.toLowerCase()).maybeSingle();

  if (!profile) {
    // Try auth directly
    const { data: authList } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const authUser = authList?.users?.find(u => u.email?.toLowerCase() === email.toLowerCase());
    if (!authUser) {
      console.log(`  ✗ No user found for ${email} — skipping.\n`);
      return;
    }
    console.log(`  Auth user found (no profile row): ${authUser.id}`);
    if (!DRY_RUN) {
      const { error } = await admin.auth.admin.deleteUser(authUser.id);
      if (error) console.log(`  ✗ auth.users delete failed: ${error.message}`);
      else       console.log(`  ✓ auth user deleted`);
    }
    return;
  }

  const uid = profile.id;
  console.log(`  User ID : ${uid}`);
  console.log(`  Name    : ${profile.display_name || '—'}\n`);

  // ── 1. Collect all R2 keys BEFORE any DB deletions ────────────────────────
  console.log('Collecting R2 keys...');
  const r2Keys = new Set();

  // media_items (quotes + projects, polymorphic)
  const { data: mediaItems } = await admin.from('media_items').select('r2_key').eq('created_by', uid);
  for (const m of mediaItems || []) if (m.r2_key) r2Keys.add(m.r2_key);

  // uploaded_quotes
  const { data: uploadedQuotes } = await admin.from('uploaded_quotes').select('r2_key').eq('owner_id', uid);
  for (const q of uploadedQuotes || []) if (q.r2_key) r2Keys.add(q.r2_key);

  // pre_check_media (via pre_checks owned by user)
  const { data: userPreChecks } = await admin.from('pre_checks').select('id').eq('owner_id', uid);
  const preCheckIds = (userPreChecks || []).map(p => p.id);
  if (preCheckIds.length > 0) {
    const { data: pcMedia } = await admin.from('pre_check_media').select('r2_key').in('pre_check_id', preCheckIds);
    for (const m of pcMedia || []) if (m.r2_key) r2Keys.add(m.r2_key);
  }

  // website sections (gallery items + about photo)
  const { data: website } = await admin.from('user_websites').select('id').eq('user_id', uid).maybeSingle();
  if (website) {
    const { data: wsSections } = await admin.from('website_sections').select('content').eq('website_id', website.id);
    for (const s of wsSections || []) {
      if (!s.content) continue;
      if (s.content.photo_r2_key) r2Keys.add(s.content.photo_r2_key);
      for (const item of s.content.items || []) if (item.r2_key) r2Keys.add(item.r2_key);
    }
  }

  // survey_media (old table, via surveys)
  const { data: userSurveys } = await admin.from('surveys').select('id').eq('owner_id', uid);
  const surveyIds = (userSurveys || []).map(s => s.id);
  if (surveyIds.length > 0) {
    const { data: surveyMedia } = await admin.from('survey_media').select('drive_file_id').in('survey_id', surveyIds);
    for (const m of surveyMedia || []) if (m.drive_file_id) r2Keys.add(m.drive_file_id);
  }

  // diary photos
  const { data: diaryPhotos } = await admin.from('diary_photos').select('drive_file_id').eq('uploaded_by', uid);
  for (const p of diaryPhotos || []) if (p.drive_file_id) r2Keys.add(p.drive_file_id);

  // invoice + payment item files (via projects)
  const { data: userProjects } = await admin.from('projects').select('id').eq('owner_id', uid);
  const projectIds = (userProjects || []).map(p => p.id);
  if (projectIds.length > 0) {
    const { data: invoiceFiles } = await admin.from('invoices').select('storage_path').in('project_id', projectIds);
    for (const f of invoiceFiles || []) if (f.storage_path) r2Keys.add(f.storage_path);

    const { data: payItems } = await admin.from('payment_plan_items').select('id').in('project_id', projectIds);
    const payItemIds = (payItems || []).map(i => i.id);
    if (payItemIds.length > 0) {
      const { data: payFiles } = await admin.from('payment_item_files').select('storage_path').in('item_id', payItemIds);
      for (const f of payFiles || []) if (f.storage_path) r2Keys.add(f.storage_path);
    }
  }

  console.log(`  Found ${r2Keys.size} R2 object(s)\n`);

  // ── 2. DB deletions (dependency order) ───────────────────────────────────
  console.log('DB rows:');

  if (preCheckIds.length > 0) {
    const { data: pcm } = await admin.from('pre_check_media').select('id').in('pre_check_id', preCheckIds);
    console.log(`  ${String(pcm?.length ?? 0).padStart(4)}  pre_check_media`);
    if (!DRY_RUN && (pcm?.length ?? 0) > 0)
      await admin.from('pre_check_media').delete().in('pre_check_id', preCheckIds);
  } else {
    console.log(`     0  pre_check_media`);
  }
  await countAndDelete('pre_checks',             'pre_checks',             { owner_id: uid });
  await countAndDelete('ideas',                  'ideas',                  { owner_id: uid });
  await countAndDelete('diary_entries',          'diary_entries',          { owner_id: uid });
  await countAndDelete('labour_entries',         'labour_entries',         { owner_id: uid });
  await countAndDelete('labour_rates',           'labour_rates',           { owner_id: uid });
  await countAndDelete('appointments',           'appointments',           { owner_id: uid });
  await countAndDelete('media_items',            'media_items',            { created_by: uid });

  // Projects cascade: invoices, payment_plans, project_members, diary, labour
  await countAndDelete('projects',               'projects',               { owner_id: uid });

  // Quotes cascade: sections, entries, drawings, media, comments
  await countAndDelete('quotes',                 'quotes',                 { owner_id: uid });

  // Surveys cascade: entries, items, drawings, media
  await countAndDelete('surveys',                'surveys',                { owner_id: uid });

  await countAndDelete('jobs',                   'jobs',                   { owner_id: uid });
  await countAndDelete('clients',                'clients',                { owner_id: uid });

  // Templates
  await countAndDelete('template_usage_events',  'template_usage_events',  { owner_id: uid });
  await countAndDelete('uploaded_quotes',        'uploaded_quotes',        { owner_id: uid });
  await countAndDelete('templates (own)',        'templates',              { owner_id: uid, is_platform: false });

  // Website
  if (website && !DRY_RUN) {
    await admin.from('website_sections').delete().eq('website_id', website.id);
    await admin.from('website_leads').delete().eq('website_id', website.id);
    await admin.from('user_websites').delete().eq('id', website.id);
    console.log(`     ✓  user_websites + sections + leads`);
  } else if (website) {
    console.log(`     1   user_websites`);
  }

  // Collectives owned by user
  const { data: ownedMemberships } = await admin
    .from('collective_members').select('collective_id').eq('user_id', uid).eq('role', 'owner');
  const collectiveIds = (ownedMemberships || []).map(m => m.collective_id);
  if (collectiveIds.length > 0) {
    console.log(`  ${String(collectiveIds.length).padStart(4)}  collectives (owned — cascades members/invites)`);
    if (!DRY_RUN) await admin.from('jobs').delete().in('collective_id', collectiveIds);
    if (!DRY_RUN) await admin.from('collectives').delete().in('id', collectiveIds);
  }

  await countAndDelete('collective_members',     'collective_members',     { user_id: uid });
  await countAndDelete('collective_invitations', 'collective_invitations', { user_id: uid });

  await countAndDelete('notifications',          'notifications',          { user_id: uid });
  await countAndDelete('ai_usage',               'ai_usage',               { user_id: uid });
  await countAndDelete('subscriptions',          'subscriptions',          { user_id: uid });
  await countAndDelete('audit_logs',             'audit_logs',             { user_id: uid });

  // trial_emails is keyed by email
  const { data: trialRow } = await admin.from('trial_emails').select('email').eq('email', email.toLowerCase()).maybeSingle();
  if (trialRow) {
    console.log(`     1   trial_emails`);
    if (!DRY_RUN) await admin.from('trial_emails').delete().eq('email', email.toLowerCase());
  }

  // Profile row
  console.log(`     1   profiles`);
  if (!DRY_RUN) await admin.from('profiles').delete().eq('id', uid);

  // Auth user — must be last
  console.log(`     1   auth.users`);
  if (!DRY_RUN) {
    const { error } = await admin.auth.admin.deleteUser(uid);
    if (error) console.log(`       ✗ auth.users delete failed: ${error.message}`);
  }

  // ── 3. Delete R2 objects ─────────────────────────────────────────────────
  if (r2Keys.size > 0) {
    console.log(`\nR2 deletions (${r2Keys.size} objects):`);
    if (!DRY_RUN) {
      let ok = 0, fail = 0;
      for (const key of r2Keys) {
        try {
          await deleteR2Key(key);
          ok++;
        } catch (err) {
          console.log(`  ✗ ${key}: ${err.message}`);
          fail++;
        }
      }
      console.log(`  ✓ ${ok} deleted, ${fail} failed`);
    } else {
      for (const key of r2Keys) console.log(`  (dry) ${key}`);
    }
  }

  console.log(`\n${DRY_RUN ? '🔍 Dry run complete — nothing deleted.' : '✅ Purge complete.'}\n`);
}

// ── Run for each email ────────────────────────────────────────────────────────
for (const email of EMAILS) {
  await purgeUser(email.trim().toLowerCase());
}
