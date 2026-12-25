import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { documentCreateBlock } from '@/lib/checkGate';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { hasPendingTransfer } from '@/lib/transferLock';
import { liveProject, linkQuoteToProject, copyQuoteRooms, reopenJob } from '@/lib/quoteProject';

export async function POST(request, { params }) {
  const { id } = await params;

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();

  const { data: quote } = await admin.from('quotes').select('*').eq('id', id).is('deleted_at', null).single();
  if (!quote) return Response.json({ error: 'Az ajánlat nem található.' }, { status: 404 });

  // Only owner/admin can accept
  const isOwner = quote.owner_id === user.id || quote.created_by === user.id;
  let isKollektivOwner = false;
  if (!isOwner && quote.collective_id) {
    const { data: mem } = await admin
      .from('collective_members')
      .select('role')
      .eq('collective_id', quote.collective_id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();
    isKollektivOwner = mem?.role === 'owner';
  }
  if (!isOwner && !isKollektivOwner) {
    return Response.json({ error: 'Csak a tulajdonos fogadhatja el az ajánlatot.' }, { status: 403 });
  }

  if (quote.is_read_only)
    return Response.json({ error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.', read_only: true }, { status: 403 });

  if (quote.locked_reason)
    return Response.json({ error: 'Ez a dokumentum csak olvasható.', locked_reason: quote.locked_reason }, { status: 423 });

  if (!isOwner && await hasPendingTransfer('quote', id))
    return Response.json({ error: 'Ez a dokumentum átadás alatt áll, ezért nem módosítható.' }, { status: 423 });

  const statusBlocked = await checkCollectiveStatus(admin, quote.collective_id);
  if (statusBlocked) return statusBlocked;

  const { data: profile } = await admin.from('profiles')
    .select('role, display_name, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id).single();
  const audit = {
    entityId:   quote.collective_id || user.id,
    userId:     user.id,
    userName:   profile?.display_name || user.email,
    targetType: 'quote',
    targetId:   id,
    targetName: quote.title,
  };

  // An offer gets one project. If it has one (the status was reverted, or a second tap), only the status changes.
  const existing = await liveProject(admin, quote.project_id);
  if (existing) {
    if (quote.status !== 'accepted') {
      const { error } = await admin.from('quotes').update({ status: 'accepted' }).eq('id', id);
      if (error) return Response.json({ error: error.message }, { status: 500 });
      await reopenJob(admin, quote.job_id);
      logAudit({ ...audit, action: 'quote.accepted', details: { project_id: existing.id, project_name: existing.name } });
    }
    return Response.json({ project: existing });
  }

  // Accepting creates a project, so the caller needs the right to create one
  const createBlocked = documentCreateBlock(profile, 'project', !!quote.collective_id);
  if (createBlocked) return createBlocked;

  // 1. Create the project first
  const projDescription = [quote.work_type, quote.description].filter(Boolean).join(' – ');
  const { data: proj, error: projErr } = await admin
    .from('projects')
    .insert([{
      owner_id:      user.id,
      collective_id: quote.collective_id || null,
      name:          quote.title,
      description:   projDescription || null,
      created_by:    user.id,
      start_date:    quote.start_date || null,
      end_date:      quote.end_date   || null,
      client_id:     quote.client_id  || null,
      survey_id:     quote.survey_id  || null,
      ...(quote.job_id && { job_id: quote.job_id }),
    }])
    .select()
    .single();

  if (projErr) {
    logAudit({ ...audit, action: 'Quote accept failed', details: { error: projErr.message } });
    return Response.json({ error: 'A projekt létrehozása sikertelen. Kérjük, próbáld újra.' }, { status: 500 });
  }

  // 2. Only update the quote after the project is confirmed created
  const { linked, error: quoteErr } = await linkQuoteToProject(admin, quote, proj.id);

  if (!linked) {
    // Either the update failed or another request linked a project first: drop ours
    await admin.from('projects').update({ deleted_at: new Date().toISOString() }).eq('id', proj.id);
    const { data: fresh } = await admin.from('quotes').select('project_id').eq('id', id).maybeSingle();
    const winner = !quoteErr && await liveProject(admin, fresh?.project_id);
    if (winner) return Response.json({ project: winner });
    logAudit({ ...audit, action: 'Quote accept failed', details: { error: quoteErr?.message || 'offer changed' } });
    return Response.json({ error: 'A projekt létrejött, de az ajánlat státusza nem frissült. Kérjük, próbáld újra.' }, { status: 500 });
  }

  const { error: roomsErr } = await copyQuoteRooms(admin, proj.id, id);
  if (roomsErr) logAudit({ ...audit, action: 'Rooms sync from quote failed', details: { project_id: proj.id, error: roomsErr.message } });
  await reopenJob(admin, quote.job_id);

  logAudit({ ...audit, action: 'quote.accepted', details: { project_id: proj.id, project_name: proj.name } });

  return Response.json({ project: proj });
}
