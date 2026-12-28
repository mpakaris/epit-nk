import { deleteFileIfUnused } from '@/lib/mediaUsage';
import { createAdminClient } from '@/lib/supabase/admin';
import { cancelPaidSubscriptions } from '@/lib/creemCancel';

/**
 * Soft-deletes a user:
 * - Deletes their personal workspace (projects, quotes, surveys, pre-checks, clients) and public website
 * - Removes them from all collectives
 * - Anonymizes their profile (UUID kept for FK integrity)
 * - Bans them in Supabase Auth (can't log in, UUID preserved)
 *
 * Collective contributions (diary entries, invoices, etc.) are kept intact,
 * attributed to "Törölt felhasználó".
 */
export async function softDeleteUser(userId) {
  const admin = createAdminClient();

  // ── 0. Stop the billing: throws, and nothing is deleted, if Creem refuses ────
  await cancelPaidSubscriptions(admin, userId);

  // ── 1. Delete personal workspace data ────────────────────────────────────────

  const { data: personalProjects } = await admin
    .from('projects').select('id').eq('owner_id', userId).is('collective_id', null);
  const projectIds = (personalProjects || []).map(p => p.id);

  if (projectIds.length) {
    await admin.from('invoice_section_splits').delete().in('project_id', projectIds);
    await admin.from('payment_plan_items').delete().in('project_id', projectIds);
    await admin.from('diary_entries').delete().in('project_id', projectIds);
    await admin.from('project_rooms').delete().in('project_id', projectIds);
    await admin.from('project_members').delete().in('project_id', projectIds);
    await admin.from('labour_entries').delete().in('project_id', projectIds);
    await admin.from('invoices').delete().in('project_id', projectIds);
    await admin.from('projects').delete().in('id', projectIds);
  }

  const { data: personalQuotes } = await admin
    .from('quotes').select('id').eq('owner_id', userId).is('collective_id', null);
  const quoteIds = (personalQuotes || []).map(q => q.id);

  if (quoteIds.length) {
    await admin.from('quote_entries').delete().in('quote_id', quoteIds);
    await admin.from('quote_sections').delete().in('quote_id', quoteIds);
    await admin.from('quotes').delete().in('id', quoteIds);
  }

  const { data: personalSurveys } = await admin
    .from('surveys').select('id').eq('owner_id', userId).is('collective_id', null);
  const surveyIds = (personalSurveys || []).map(s => s.id);

  if (surveyIds.length) {
    await admin.from('survey_entries').delete().in('survey_id', surveyIds);
    await admin.from('survey_media').delete().in('survey_id', surveyIds);
    await admin.from('survey_drawings').delete().in('survey_id', surveyIds);
    await admin.from('surveys').delete().in('id', surveyIds);
  }

  const { data: preChecks } = await admin
    .from('pre_checks').select('id').eq('owner_id', userId).is('collective_id', null);
  const preCheckIds = (preChecks || []).map(p => p.id);

  if (preCheckIds.length) {
    const { data: media } = await admin.from('pre_check_media').select('r2_key').in('pre_check_id', preCheckIds);
    await admin.from('pre_check_media').delete().in('pre_check_id', preCheckIds);
    await Promise.allSettled((media || []).map(m => deleteFileIfUnused(admin, m.r2_key)));
    await admin.from('pre_checks').delete().in('id', preCheckIds);
  }

  await admin.from('jobs').delete().eq('owner_id', userId).is('collective_id', null);

  // Takes the public page offline; its sections and visitors' enquiries go with it (cascade)
  const { error: siteError } = await admin.from('user_websites').delete().eq('user_id', userId);
  if (siteError) throw new Error(`The account was not deleted: ${siteError.message}`);

  await admin.from('clients').delete().eq('owner_id', userId);
  // Reviews carry the reviewer's name: take them off with the account
  await admin.from('client_reviews').update({ deleted_at: new Date().toISOString(), status: 'rejected' }).eq('owner_id', userId);

  // ── 2. Remove from all collectives ───────────────────────────────────────────
  await admin.from('collective_members').delete().eq('user_id', userId);

  // ── 3. Ban auth user (preserves UUID, blocks login) ──────────────────────────
  const { error: banError } = await admin.auth.admin.updateUserById(userId, { ban_duration: '876000h' });
  if (banError) throw new Error(`Data removed, but sign-in is not blocked: ${banError.message}`);

  // ── 4. Anonymize profile ─────────────────────────────────────────────────────
  const { error: profileError } = await admin.from('profiles').update({
    display_name:          'Törölt felhasználó',
    email:                 null,
    first_name:            null,
    last_name:             null,
    company_name:          null,
    tax_number:            null,
    street:                null,
    street_number:         null,
    zip:                   null,
    city:                  null,
    terms_pdf_url:         null,
    terms_pdf_name:        null,
    terms_pdf_uploaded_at: null,
    active_collective_id:  null,
    scheduled_deletion_at: null,
    deleted_at:            new Date().toISOString(),
  }).eq('id', userId);
  if (profileError) throw new Error(`The account was not deleted: ${profileError.message}`);
}
