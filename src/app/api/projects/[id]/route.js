import { documentFieldError } from '@/lib/documentInput';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { clientBlock } from '@/lib/clientAccess';
import { logAudit } from '@/lib/audit';
import { hasPendingTransfer, canUnlockToPersonal } from '@/lib/transferLock';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { sendEmail } from '@/lib/email';
import { wrapEmail, buildProjectStatusEmailHtml } from '@/lib/emailTemplates';
import { ownerOnlyResponse, isDocOwner } from '@/lib/docAccess';

async function getCallerAndProject(id) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { err: 'Unauthenticated', status: 401 };

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('role, active_collective_id, display_name, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id)
    .single();
  if (!profile) return { err: 'Forbidden', status: 403 };

  const { data: project } = await admin
    .from('projects')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .single();
  if (!project) return { err: 'Not found', status: 404 };

  const isSuperAdmin = profile.role === 'superadmin';
  const isOwner      = isDocOwner(project, user.id);

  // Superadmin: always allowed
  if (isSuperAdmin) return { user, profile, admin, project };

  // Owner: always allowed
  if (isOwner) return { user, profile, admin, project };

  // Collective member: allowed if project is in a collective the user belongs to
  if (project.collective_id) {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role')
      .eq('collective_id', project.collective_id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();
    if (mem) return { user, profile, admin, project, memberRole: mem.role };
  }

  return { err: 'Forbidden', status: 403 };
}

export async function GET(request, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: project } = await admin.from('projects').select('*').eq('id', id).is('deleted_at', null).single();
  if (!project) return Response.json({ error: 'Not found' }, { status: 404 });

  const { data: profile } = await admin.from('profiles').select('role, active_collective_id, display_name, is_subscription_premium, subscription_tier, trial_ends_at').eq('id', user.id).single();
  const isSuperAdmin = profile?.role === 'superadmin';
  const isOwner      = isDocOwner(project, user.id);
  let allowed = isSuperAdmin || isOwner;

  if (!allowed && project.collective_id) {
    const { data: mem } = await admin
      .from('collective_members')
      .select('collective_id')
      .eq('collective_id', project.collective_id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();
    allowed = !!mem;
  }
  if (!allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });

  const [memberRes, clientRes, usersRes] = await Promise.all([
    admin.from('project_members').select('user_id').eq('project_id', id),
    project.client_id
      ? admin.from('clients').select('*').eq('id', project.client_id).is('deleted_at', null).single()
      : Promise.resolve({ data: null }),
    project.collective_id
      ? admin.from('collective_members').select('user_id, role, profiles!collective_members_user_id_fkey(id, display_name, email, role)').eq('collective_id', project.collective_id).eq('status', 'active')
      : admin.from('profiles').select('id, display_name, email, role').eq('id', user.id),
  ]);

  const collectiveUsers = project.collective_id
    ? (usersRes.data || []).map(m => ({ ...m.profiles, collective_role: m.role }))
    : (usersRes.data || []);

  return Response.json({
    project: { ...project, members: (memberRes.data || []).map(m => m.user_id) },
    // Clients are private to their owner: other members get name and email only
    client: !clientRes.data ? null
      : clientRes.data.owner_id === user.id || isSuperAdmin ? clientRes.data
      : { id: clientRes.data.id, name: clientRes.data.name, email: clientRes.data.email, owner_id: clientRes.data.owner_id },
    entityUsers: collectiveUsers,
  });
}

export async function PATCH(request, { params }) {
  const { id } = await params;
  const ctx = await getCallerAndProject(id);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  const fields = await request.json();
  const isOwner          = isDocOwner(ctx.project, ctx.user.id);
  const isSuperAdmin     = ctx.profile.role === 'superadmin';
  const isKollektivOwner = ctx.memberRole === 'owner';

  if (!isOwner && !isSuperAdmin && !isKollektivOwner)
    return ownerOnlyResponse();

  if (!isSuperAdmin && ctx.project.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  // Unlock is a recovery action allowed even on frozen collectives
  if (fields._action !== 'unlock') {
    const statusBlocked = await checkCollectiveStatus(ctx.admin, ctx.project.collective_id);
    if (statusBlocked) return statusBlocked;
  }

  // Unlock action
  if (fields._action === 'unlock') {
    if (!isOwner && !isSuperAdmin)
      return Response.json({ error: 'Csak a dokumentum tulajdonosa oldhatja fel a zárolást.' }, { status: 403 });
    const check = canUnlockToPersonal(ctx.profile, ctx.project);
    if (!check.allowed)
      return Response.json({ error: 'A feloldáshoz Alap vagy Prémium előfizetés szükséges.', reason: check.reason }, { status: 402 });
    const { data, error } = await ctx.admin.from('projects')
      .update({ locked_reason: null, locked_at: null })
      .eq('id', id).select().single();
    if (error) return Response.json({ error: error.message }, { status: 400 });
    return Response.json({ project: data });
  }

  // Block edits if document is locked
  if (!isSuperAdmin && ctx.project.locked_reason)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', locked_reason: ctx.project.locked_reason }, { status: 423 });

  if (!isSuperAdmin && !isOwner && await hasPendingTransfer('project', id))
    return Response.json({ error: 'Ez a dokumentum átadás alatt áll, ezért nem módosítható.' }, { status: 423 });

  const statusReason = typeof fields.status_reason === 'string' ? fields.status_reason.trim() : null;

  const allowed = ['name', 'description', 'start_date', 'end_date', 'client_id', 'closed_at', 'archived_at', 'status',
                   'cost_target'];
  const update = {};
  for (const k of allowed) if (k in fields) update[k] = fields[k];
  const badClient = await clientBlock(ctx.admin, { clientId: update.client_id, userId: ctx.user.id, jobId: ctx.project.job_id, currentClientId: ctx.project.client_id, collectiveId: ctx.project.collective_id, role: ctx.profile.role });
  if (badClient) return badClient;
  const invalid = documentFieldError(update);
  if (invalid) return Response.json({ error: invalid }, { status: 400 });

  update.updated_at      = new Date().toISOString();
  update.updated_by_name = ctx.profile.display_name || ctx.user.email;

  const { data, error } = await ctx.admin.from('projects').update(update).eq('id', id).select().single();
  if (error) {
    if (error.code === '23503') return Response.json({ error: 'A kiválasztott ügyfél már nem létezik.' }, { status: 400 });
    return Response.json({ error: error.message }, { status: 400 });
  }

  const auditAction = fields.status ? 'project.status_changed' : 'project.edited';
  logAudit({
    entityId: ctx.project.collective_id || ctx.user.id,
    userId: ctx.user.id,
    userName: ctx.profile.display_name || ctx.user.email,
    action: auditAction,
    targetType: 'project',
    targetId: id,
    targetName: data.name,
    details: fields.status
      ? { status: fields.status, ...(statusReason ? { status_reason: statusReason } : {}) }
      : null,
  });

  const STATUS_EMAIL_LABELS = { active: 'Aktív', paused: 'Szüneteltetett', closed: 'Lezárt' };
  // Fire-and-forget email notifications to all project members (except the actor)
  if (fields.status) {
    const newStatusLabel = STATUS_EMAIL_LABELS[fields.status] || fields.status;
    const actorName      = ctx.profile.display_name || ctx.user.email;
    const projectUrl     = `${process.env.NEXT_PUBLIC_APP_URL}/projektek/${id}`;

    (async () => {
      try {
        let memberEmails = [];
        if (ctx.project.collective_id) {
          const { data: members } = await ctx.admin
            .from('collective_members')
            .select('profiles!collective_members_user_id_fkey(email, locale)')
            .eq('collective_id', ctx.project.collective_id)
            .eq('status', 'active')
            .neq('user_id', ctx.user.id);
          memberEmails = (members || []).map(m => m.profiles?.email).filter(Boolean);
        } else {
          const { data: rows } = await ctx.admin
            .from('project_members')
            .select('profiles(email)')
            .eq('project_id', id)
            .neq('user_id', ctx.user.id);
          memberEmails = (rows || []).map(r => r.profiles?.email).filter(Boolean);
          // Also notify the owner if they are not the actor
          if (ctx.project.owner_id && ctx.project.owner_id !== ctx.user.id) {
            const { data: ownerProfile } = await ctx.admin
              .from('profiles').select('email').eq('id', ctx.project.owner_id).single();
            if (ownerProfile?.email && !memberEmails.includes(ownerProfile.email)) {
              memberEmails.push(ownerProfile.email);
            }
          }
        }
        if (memberEmails.length === 0) return;
        const html = wrapEmail(
          buildProjectStatusEmailHtml({ projectName: data.name, newStatusLabel, actorName, reason: statusReason, projectUrl }),
          `${data.name}: ${newStatusLabel}`
        );
        await sendEmail({ to: memberEmails, subject: `${data.name}: állapot → ${newStatusLabel}`, html });
      } catch (err) {
        console.error('Project status email failed (non-fatal):', err.message);
      }
    })();
  }

  return Response.json({ project: data });
}

export async function DELETE(request, { params }) {
  const { id } = await params;
  const ctx = await getCallerAndProject(id);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  const isOwner          = isDocOwner(ctx.project, ctx.user.id);
  const isSuperAdmin     = ctx.profile.role === 'superadmin';
  const isKollektivOwner = ctx.memberRole === 'owner';
  if (!isOwner && !isSuperAdmin && !isKollektivOwner)
    return ownerOnlyResponse();

  if (!isSuperAdmin && ctx.project.is_seed)
    return Response.json({ error: 'A mintadokumentum nem törölhető.' }, { status: 403 });

  const statusBlockedDel = await checkCollectiveStatus(ctx.admin, ctx.project.collective_id);
  if (statusBlockedDel) return statusBlockedDel;

  if (!isSuperAdmin && await hasPendingTransfer('project', id))
    return Response.json({ error: 'Ez a dokumentum átadás alatt áll, ezért nem módosítható.' }, { status: 423 });

  const { error } = await ctx.admin.from('projects')
    .update({ deleted_at: new Date().toISOString() }).eq('id', id);
  if (error) return Response.json({ error: error.message }, { status: 400 });

  logAudit({
    entityId: ctx.project.collective_id || ctx.user.id,
    userId: ctx.user.id,
    userName: ctx.profile.display_name || ctx.user.email,
    action: 'project.deleted',
    targetType: 'project',
    targetId: id,
    targetName: ctx.project.name,
  });
  return Response.json({ success: true });
}
