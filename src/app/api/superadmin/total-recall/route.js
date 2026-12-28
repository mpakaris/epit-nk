import { deleteFileIfUnused } from '@/lib/mediaUsage';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { accountTarget } from '@/lib/accountTarget';
import { cancelPaidSubscriptions } from '@/lib/creemCancel';

async function assertSuperAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { admin: null };
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role, display_name').eq('id', user.id).single();
  return profile?.role === 'superadmin' ? { admin, user, profile } : { admin: null };
}

// GET — list all users + aggregate stats
export async function GET() {
  const { admin } = await assertSuperAdmin();
  if (!admin) return Response.json({ error: 'Unauthorized' }, { status: 403 });

  const [
    { data: profiles, error },
    { count: collectivesCount },
    { count: surveysCount },
  ] = await Promise.all([
    admin.from('profiles').select('id, email, display_name, subscription_tier, is_subscription_premium, created_at').order('created_at', { ascending: false }),
    admin.from('collectives').select('id', { count: 'exact', head: true }),
    admin.from('surveys').select('id', { count: 'exact', head: true }).is('deleted_at', null),
  ]);

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({
    users: profiles ?? [],
    stats: {
      collectives: collectivesCount ?? 0,
      surveys:     surveysCount     ?? 0,
    },
  });
}

// DELETE — total recall: wipe every trace of a user including R2 media
export async function DELETE(req) {
  const { admin, user: saUser, profile: saProfile } = await assertSuperAdmin();
  if (!admin) return Response.json({ error: 'Unauthorized' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const { profile, response } = await accountTarget(admin, body, { allowDeleted: true });
  if (response) return response;
  const email = profile.email;

  // Before anything is removed: the subscription ids are in the rows about to be deleted
  try {
    await cancelPaidSubscriptions(admin, profile.id);
  } catch (err) {
    await logAudit({ userId: saUser.id, userName: saProfile.display_name || '', action: 'Total recall refused: subscription cancel failed', targetType: 'payment', targetId: profile.id, targetName: email, details: { error: err.message } });
    return Response.json({ error: err.message }, { status: 502 });
  }

  const uid = profile.id;
  await logAudit({ userId: saUser.id, userName: saProfile.display_name || '', action: 'Total recall initiated', targetType: 'admin', targetId: uid, targetName: email, details: { target_email: email } });
  const errors = [];

  const attempt = async (label, fn) => {
    try {
      const result = await fn();
      if (result?.error) throw result.error;
    }
    catch (e) { errors.push(`${label}: ${e.message}`); }
  };

  // ── Collect all R2 keys before any DB deletions ──────────────────────────

  const r2Keys = [];

  // survey_media (via surveys owned by user)
  const { data: userSurveys } = await admin.from('surveys').select('id').eq('owner_id', uid);
  const surveyIds = (userSurveys || []).map(s => s.id);
  if (surveyIds.length > 0) {
    const { data: surveyMedia } = await admin
      .from('survey_media')
      .select('drive_file_id')
      .in('survey_id', surveyIds);
    for (const m of surveyMedia || []) if (m.drive_file_id) r2Keys.push(m.drive_file_id);
  }

  // diary_photos uploaded by this user
  const { data: diaryPhotos } = await admin
    .from('diary_photos')
    .select('drive_file_id')
    .eq('uploaded_by', uid);
  for (const p of diaryPhotos || []) if (p.drive_file_id) r2Keys.push(p.drive_file_id);

  // invoices + payment_item_files (via projects owned by user)
  const invoicePaths = []; // Supabase Storage, not R2
  const { data: userProjects } = await admin.from('projects').select('id').eq('owner_id', uid);
  const projectIds = (userProjects || []).map(p => p.id);
  if (projectIds.length > 0) {
    const { data: invoiceFiles } = await admin
      .from('invoices')
      .select('storage_path')
      .in('project_id', projectIds)
      .neq('storage_path', '');
    for (const f of invoiceFiles || []) if (f.storage_path) r2Keys.push(f.storage_path);

    const { data: invoiceRows } = await admin.from('invoices').select('id').in('project_id', projectIds);
    const { data: extraFiles } = await admin
      .from('invoice_media')
      .select('storage_path')
      .in('invoice_id', (invoiceRows || []).map(i => i.id));
    for (const f of [...(invoiceFiles || []), ...(extraFiles || [])]) if (f.storage_path) invoicePaths.push(f.storage_path);

    const { data: paymentItems } = await admin
      .from('payment_plan_items')
      .select('id')
      .in('project_id', projectIds);
    const itemIds = (paymentItems || []).map(i => i.id);
    if (itemIds.length > 0) {
      const { data: paymentFiles } = await admin
        .from('payment_item_files')
        .select('storage_path')
        .in('item_id', itemIds);
      for (const f of paymentFiles || []) if (f.storage_path) r2Keys.push(f.storage_path);
    }
  }

  // website_sections: gallery items (content.items[].r2_key) + about photo (content.photo_r2_key)
  const { data: website } = await admin
    .from('user_websites')
    .select('id')
    .eq('user_id', uid)
    .maybeSingle();
  if (website) {
    const { data: sections } = await admin
      .from('website_sections')
      .select('content')
      .eq('website_id', website.id);
    for (const section of sections || []) {
      if (!section.content) continue;
      if (section.content.photo_r2_key) r2Keys.push(section.content.photo_r2_key);
      if (Array.isArray(section.content.items)) {
        for (const item of section.content.items) {
          if (item.r2_key) r2Keys.push(item.r2_key);
        }
      }
    }
  }

  // ── Delete DB rows ────────────────────────────────────────────────────────

  // Rows that point at the profile without ON DELETE: they would block its removal
  await attempt('appointments', () => admin.from('appointments').delete().eq('owner_id', uid));
  await attempt('appointment authors', () => admin.from('appointments').update({ created_by: null }).eq('created_by', uid));
  await attempt('transfers sent', () => admin.from('transfer_requests').delete().eq('from_user_id', uid));
  await attempt('transfers resolved', () => admin.from('transfer_requests').update({ resolved_by: null }).eq('resolved_by', uid));
  await attempt('invitations sent', () => admin.from('collective_members').update({ invited_by: null }).eq('invited_by', uid));
  await attempt('messages', () => admin.from('messages').update({ sender_user_id: null }).eq('sender_user_id', uid));
  await attempt('client shares', () => admin.from('client_collective_shares').delete().eq('shared_by', uid));
  await attempt('resolved comments', () => admin.from('quote_client_comments').update({ resolved_by: null }).eq('resolved_by', uid));

  // Personal content
  await attempt('projects',  () => admin.from('projects').delete().eq('owner_id', uid));
  await attempt('quotes',    () => admin.from('quotes').delete().eq('owner_id', uid));
  await attempt('surveys',   () => admin.from('surveys').delete().eq('owner_id', uid));
  await attempt('clients',   () => admin.from('clients').delete().eq('owner_id', uid));

  // Owned collectives (cascades members + invitations)
  const { data: ownedMemberships } = await admin
    .from('collective_members')
    .select('collective_id')
    .eq('user_id', uid)
    .eq('role', 'owner');
  const collectiveIds = (ownedMemberships || []).map(m => m.collective_id);
  if (collectiveIds.length > 0) {
    await attempt('collectives', () => admin.from('collectives').delete().in('id', collectiveIds));
  }

  // Memberships in other collectives + any remaining invitations
  await attempt('collective_members',     () => admin.from('collective_members').delete().eq('user_id', uid));
  await attempt('collective_invitations', () => admin.from('collective_invitations').delete().eq('user_id', uid));

  // Billing
  await attempt('subscriptions', () => admin.from('subscriptions').delete().eq('user_id', uid));
  await attempt('trial_emails',  () => admin.from('trial_emails').delete().eq('email', email.trim().toLowerCase()));

  // Audit log
  await attempt('audit_logs', () => admin.from('audit_logs').delete().eq('user_id', uid));

  // Profile row
  await attempt('profiles', () => admin.from('profiles').delete().eq('id', uid));

  // With the profile still there, keep the sign-in account and the files so it can be run again
  if (errors.some(e => e.startsWith('profiles:'))) {
    await logAudit({ userId: saUser.id, userName: saProfile.display_name || '', action: 'Total recall failed', targetType: 'admin', targetId: uid, targetName: email, details: { errors } });
    return Response.json({ error: `The account was not erased. ${errors.join('; ')}` }, { status: 500 });
  }

  // Auth user (must come last)
  await attempt('auth.users', async () => {
    const { error } = await admin.auth.admin.deleteUser(uid);
    if (error) throw error;
  });

  // ── Delete invoice files ──────────────────────────────────────────────────

  // The user's own upload folder, plus files others added to the user's projects.
  const { data: ownFiles } = await admin.storage.from('invoices').list(uid, { limit: 1000 });
  const allInvoicePaths = [...new Set([...invoicePaths, ...(ownFiles || []).map(f => `${uid}/${f.name}`)])];
  if (allInvoicePaths.length > 0) {
    await attempt('invoice files', async () => {
      const { error } = await admin.storage.from('invoices').remove(allInvoicePaths);
      if (error) throw error;
    });
  }

  // ── Delete R2 objects ─────────────────────────────────────────────────────

  const uniqueKeys = [...new Set(r2Keys)];
  const r2Errors = [];
  await Promise.all(uniqueKeys.map(async key => {
    try { await deleteFileIfUnused(admin, key); }
    catch (e) { r2Errors.push(`r2:${key}: ${e.message}`); }
  }));

  console.log(`[total-recall] ${email} (${uid}) wiped. DB errors: ${errors.length}, R2 deleted: ${uniqueKeys.length}, R2 errors: ${r2Errors.length}`);
  logAudit({ userId: saUser.id, userName: saProfile.display_name || '', action: 'Total recall completed', targetType: 'admin', targetId: uid, targetName: email, details: { r2_deleted: uniqueKeys.length, db_errors: errors.length } });

  return Response.json({
    ok: true,
    email,
    userId: uid,
    r2Deleted: uniqueKeys.length,
    warnings: [...errors, ...r2Errors].length > 0 ? [...errors, ...r2Errors] : undefined,
  });
}
