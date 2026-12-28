import { deleteFileIfUnused } from '@/lib/mediaUsage';
import { createAdminClient } from '@/lib/supabase/admin';
import { cancelPaidSubscriptions } from '@/lib/creemCancel';
import { rememberDeletedEmail } from '@/lib/deletedEmail';
import { collectAccountFiles, removeAccountFiles } from '@/lib/accountFiles';
import { erasePersonalData, closeOwnTeam } from '@/lib/erasePersonalData';

/**
 * Soft-deletes a user:
 * - Deletes their personal workspace (projects, quotes, surveys, pre-checks, clients) and public website
 * - Removes them from all collectives
 * - Soft-deletes the sign-in (the address is free again, the UUID stays) and anonymizes the profile
 * - Keeps the address for 12 months, so that it gets no second free trial
 *
 * Collective contributions (diary entries, invoices, etc.) are kept intact,
 * attributed to "Törölt felhasználó".
 */
export async function softDeleteUser(userId) {
  const admin = createAdminClient();

  // ── 0. Stop the billing: throws, and nothing is deleted, if Creem refuses ────
  await cancelPaidSubscriptions(admin, userId);

  // Kept first: once the sign-in is gone the address cannot be read again
  const { data: auth, error: authError } = await admin.auth.admin.getUserById(userId);
  if (authError) throw new Error(`The account was not deleted: ${authError.message}`);
  const email = auth?.user?.email;
  await rememberDeletedEmail(admin, userId, email);

  // ── 1. Delete personal workspace data ────────────────────────────────────────

  const list = async table => {
    const { data, error } = await admin.from(table).select('id').eq('owner_id', userId).is('collective_id', null);
    if (error) throw new Error(`The account was not deleted: ${error.message}`);
    return (data || []).map(row => row.id);
  };
  const projectIds = await list('projects');
  const quoteIds = await list('quotes');
  const surveyIds = await list('surveys');
  const files = await collectAccountFiles(admin, userId, { projectIds, quoteIds, surveyIds });
  if (projectIds.length + quoteIds.length + surveyIds.length) {
    const { error } = await admin.from('media_items').delete().in('document_id', [...projectIds, ...quoteIds, ...surveyIds]);
    if (error) throw new Error(`The account was not deleted: ${error.message}`);
  }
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

  if (quoteIds.length) {
    await admin.from('quote_entries').delete().in('quote_id', quoteIds);
    await admin.from('quote_sections').delete().in('quote_id', quoteIds);
    await admin.from('quotes').delete().in('id', quoteIds);
  }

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

  await erasePersonalData(admin, userId, email);

  // ── 2. Remove from all collectives ───────────────────────────────────────────
  await closeOwnTeam(admin, userId);
  await admin.from('collective_members').delete().eq('user_id', userId);

  // ── 3. Soft-delete the sign-in: hashed by Supabase, so the address can register again ──
  if (email?.includes('@')) {
    const { error } = await admin.auth.admin.deleteUser(userId, true);
    if (error) throw new Error(`Data removed, but the sign-in is not: ${error.message}`);
  }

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
    phone: null, bank_account: null, bank_name: null, iban: null, bic: null,
    offer_terms_text: null, creem_customer_id: null,
    active_collective_id:  null,
    scheduled_deletion_at: null,
    deleted_at:            new Date().toISOString(),
  }).eq('id', userId);
  if (profileError) throw new Error(`The account was not deleted: ${profileError.message}`);

  await removeAccountFiles(admin, files);
}
