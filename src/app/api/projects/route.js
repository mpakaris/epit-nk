import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { clientBlock } from '@/lib/clientAccess';
import { logAudit } from '@/lib/audit';
import { documentCreateBlock } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { jobLink } from '@/lib/jobs';
import { hasPendingTransfer } from '@/lib/transferLock';
import { liveProject, linkQuoteToProject, copyQuoteRooms, reopenJob } from '@/lib/quoteProject';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('role, active_collective_id, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id)
    .single();
  if (!profile) return Response.json({ error: 'Profile not found' }, { status: 403 });

  const { name, description, memberIds = [], startDate, endDate, clientId, collectiveId: bodyCollectiveId, quoteId, surveyId, jobId } = await request.json();
  if (!name?.trim()) return Response.json({ error: 'A projekt neve kötelező!' }, { status: 400 });

  // Body's collectiveId wins when explicitly provided (including null = personal).
  const collectiveId = bodyCollectiveId !== undefined
    ? (bodyCollectiveId || null)
    : (profile.active_collective_id || null);

  const createBlocked = documentCreateBlock(profile, 'project', !!collectiveId);
  if (createBlocked) return createBlocked;

  // If targeting a collective, only the owner/admin may create projects
  if (collectiveId && profile.role !== 'superadmin') {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('collective_id', collectiveId)
      .eq('status', 'active')
      .single();
    if (!mem || (mem.role !== 'owner'))
      return Response.json({ error: 'Csak a kollektíva tulajdonosa hozhat létre projektet.' }, { status: 403 });
  }

  const statusBlocked = await checkCollectiveStatus(admin, collectiveId);
  if (statusBlocked) return statusBlocked;

  const { data: creatorProfile } = await admin.from('profiles').select('display_name').eq('id', user.id).single();

  // The offer is checked before anything is created
  let quote = null;
  if (quoteId) {
    const { data: source } = await admin.from('quotes').select('*').eq('id', quoteId).is('deleted_at', null).maybeSingle();
    const isSuperAdmin = profile.role === 'superadmin';
    const isQuoteOwner = source && (source.owner_id === user.id || source.created_by === user.id);
    const inSameCollective = source && collectiveId && source.collective_id === collectiveId;
    if (!source || (!isQuoteOwner && !inSameCollective && !isSuperAdmin))
      return Response.json({ error: 'Az ajánlat nem található.' }, { status: 404 });
    if (!isSuperAdmin && (source.is_read_only || source.locked_reason))
      return Response.json({ error: 'Ez a dokumentum csak olvasható.', read_only: true }, { status: 403 });
    if (!isSuperAdmin && !isQuoteOwner && await hasPendingTransfer('quote', quoteId))
      return Response.json({ error: 'Ez a dokumentum átadás alatt áll, ezért nem módosítható.' }, { status: 423 });
    const quoteBlocked = await checkCollectiveStatus(admin, source.collective_id);
    if (quoteBlocked) return quoteBlocked;
    if (await liveProject(admin, source.project_id))
      return Response.json({ error: 'Ehhez az ajánlathoz már tartozik projekt.' }, { status: 409 });
    quote = source;
  }

  // A project made from an offer joins the offer's job
  let fromJobId = jobId;
  if (!fromJobId && quote?.job_id && (quote.collective_id || null) === collectiveId && (collectiveId || quote.owner_id === user.id))
    fromJobId = quote.job_id;

  const badClient = await clientBlock(admin, { clientId, userId: user.id, jobId: fromJobId, collectiveId, role: profile.role });
  if (badClient) return badClient;

  const link = await jobLink(admin, { jobId: fromJobId, surveyId, userId: user.id, collectiveId, table: 'projects', isSuperAdmin: profile.role === 'superadmin' });
  if (link.blocked) return link.blocked;

  const { data: proj, error: projErr } = await admin
    .from('projects')
    .insert([{
      owner_id:         user.id,
      collective_id:    collectiveId,
      name:             name.trim(),
      description:      description || null,
      created_by:       user.id,
      created_by_name:  creatorProfile?.display_name || null,
      start_date:       startDate || null,
      end_date:         endDate || null,
      client_id:        clientId || null,
      ...(surveyId && { survey_id: surveyId }),
      ...link.fields,
    }])
    .select()
    .single();

  if (projErr) {
    logAudit({ entityId: collectiveId || user.id, userId: user.id, userName: profile?.display_name || user.email, action: 'Project creation failed', targetType: 'project', details: { error: projErr.message } });
    return Response.json({ error: projErr.message }, { status: 400 });
  }

  // Link the offer and copy its rooms (one-time structural inheritance — no live dependency)
  if (quote) {
    const { linked, error: linkErr } = await linkQuoteToProject(admin, quote, proj.id);
    if (!linked) {
      await admin.from('projects').update({ deleted_at: new Date().toISOString() }).eq('id', proj.id);
      logAudit({ entityId: collectiveId || user.id, userId: user.id, userName: creatorProfile?.display_name || user.email, action: 'Project creation failed', targetType: 'project', details: { error: linkErr?.message || 'offer changed', quote_id: quoteId } });
      return Response.json({ error: 'A projekt létrehozása sikertelen. Kérjük, próbáld újra.' }, { status: 409 });
    }
    const { error: roomsErr } = await copyQuoteRooms(admin, proj.id, quoteId);
    if (roomsErr) logAudit({ entityId: collectiveId || user.id, userId: user.id, userName: creatorProfile?.display_name || user.email, action: 'Rooms sync from quote failed', targetType: 'project_room', targetId: proj.id, details: { error: roomsErr.message } });
    await reopenJob(admin, quote.job_id);
  }

  if (memberIds.length > 0) {
    // Validate members are in the same collective
    if (collectiveId) {
      const { data: validMembers } = await admin
        .from('collective_members')
        .select('user_id')
        .eq('collective_id', collectiveId)
        .in('user_id', memberIds)
        .eq('status', 'active');
      const validIds = (validMembers || []).map(m => m.user_id);
      if (validIds.length > 0) {
        await admin.from('project_members').insert(
          validIds.map(uId => ({ project_id: proj.id, user_id: uId }))
        );
      }
    }
  }

  logAudit({
    entityId: collectiveId || user.id,
    userId: user.id,
    userName: creatorProfile?.display_name || user.email,
    action: 'project.created',
    targetType: 'project',
    targetId: proj.id,
    targetName: proj.name,
  });

  return Response.json({ project: { ...proj, members: memberIds } });
}
