import { escapeHtml } from '@/lib/escapeHtml';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { sendEmail } from '@/lib/email';
import { wrapEmail } from '@/lib/emailTemplates';
import { checkReadOnly } from '@/lib/readOnlyGuard';
import { listLimitBlock } from '@/lib/listLimits';
import { rowBelongs } from '@/lib/docAccess';

async function getCallerAndProject(admin, userId, projectId) {
  const { data: profile } = await admin.from('profiles').select('id, role, display_name').eq('id', userId).single();
  if (!profile) return { err: 'Profile not found', status: 403 };

  const { data: project } = await admin.from('projects').select('id, owner_id, collective_id, created_by, name, status').eq('id', projectId).is('deleted_at', null).single();
  if (!project) return { err: 'Project not found', status: 404 };

  if (profile.role === 'superadmin') return { profile, project, isOwner: true };

  const isOwner = project.owner_id === userId || project.created_by === userId;
  if (isOwner) return { profile, project, isOwner: true };

  if (project.collective_id) {
    const { data: mem } = await admin.from('collective_members').select('role').eq('collective_id', project.collective_id).eq('user_id', userId).eq('status', 'active').maybeSingle();
    if (mem) return { profile, project, isOwner: false, memberRole: mem.role };
  }

  return { err: 'Forbidden', status: 403 };
}

export async function GET(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('project_id');
  if (!projectId) return Response.json({ error: 'Missing project_id' }, { status: 400 });

  const admin = createAdminClient();
  const ctx = await getCallerAndProject(admin, user.id, projectId);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });

  const { data: entries, error: entriesErr } = await admin
    .from('diary_entries')
    .select('*')
    .eq('project_id', projectId)
    .is('deleted_at', null)
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (entriesErr) return Response.json({ error: entriesErr.message }, { status: 500 });

  const entryIds = (entries || []).map(e => e.id);
  let photos = [];
  if (entryIds.length > 0) {
    const { data: p } = await admin
      .from('diary_photos')
      .select('*')
      .in('entry_id', entryIds)
      .order('created_at');
    photos = p || [];
  }

  const entriesWithPhotos = (entries || []).map(e => ({
    ...e,
    photos: photos.filter(p => p.entry_id === e.id),
  }));

  return Response.json({ entries: entriesWithPhotos });
}

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const body = await request.json();
  const { project_id, title, body: entryBody, entry_date, photo_ids, work_type, internal_note, client_note, is_public, room_id } = body;
  const tooMany = listLimitBlock(body);
  if (tooMany) return tooMany;
  if (!project_id || !title?.trim()) return Response.json({ error: 'project_id és title kötelező' }, { status: 400 });

  const admin = createAdminClient();
  const ctx = await getCallerAndProject(admin, user.id, project_id);
  if (ctx.err) return Response.json({ error: ctx.err }, { status: ctx.status });
  if (ctx.project.status === 'closed' || ctx.project.status === 'expired') return Response.json({ error: 'Lezárt projekthez nem lehet adatot hozzáadni.' }, { status: 423 });

  const statusBlocked = await checkCollectiveStatus(admin, ctx.project.collective_id);
  if (statusBlocked) return statusBlocked;

  const readOnly = await checkReadOnly(admin, 'projects', project_id, ctx.profile.role);
  if (readOnly) return readOnly;

  if (!await rowBelongs(admin, 'project_rooms', room_id, 'project_id', project_id))
    return Response.json({ error: 'Not found' }, { status: 404 });

  // Contributors cannot publish to client — owner reviews and publishes
  const canPublish = ctx.isOwner;

  const { data: entry, error: insertErr } = await admin.from('diary_entries').insert([{
    project_id,
    created_by:    user.id,
    author_name:   ctx.profile.display_name || null,
    title:         title.trim(),
    body:          entryBody || null,
    entry_date:    entry_date || new Date().toISOString().split('T')[0],
    work_type:     work_type?.trim() || null,
    internal_note: internal_note?.trim() || null,
    client_note:   client_note?.trim() || null,
    is_public:     canPublish ? Boolean(is_public) : false,
    room_id:       room_id || null,
  }]).select().single();

  if (insertErr) {
    logAudit({ entityId: ctx.project.collective_id || user.id, userId: user.id, userName: ctx.profile.display_name, action: 'Diary entry creation failed', targetType: 'diary_entry', details: { error: insertErr.message } });
    return Response.json({ error: insertErr.message }, { status: 500 });
  }

  let photos = [];
  if (Array.isArray(photo_ids) && photo_ids.length > 0) {
    await admin.from('diary_photos').update({ entry_id: entry.id }).in('id', photo_ids).eq('uploaded_by', user.id).is('entry_id', null);
    const { data: linkedPhotos } = await admin.from('diary_photos').select('*').eq('entry_id', entry.id).order('created_at');
    photos = linkedPhotos || [];
  }

  logAudit({
    entityId:   ctx.project.collective_id || user.id,
    userId:     user.id,
    userName:   ctx.profile.display_name,
    action:     'diary.created',
    targetType: 'project',
    targetId:   project_id,
    targetName: title.trim(),
    details:    { diary_entry_id: entry.id, title: title.trim(), is_public: entry.is_public },
  });

  // Notify owner when a contributor creates a diary entry
  if (!ctx.isOwner) {
    const ownerId = ctx.project.owner_id || ctx.project.created_by;
    (async () => {
      try {
        const [{ data: ownerProfile }, collectiveRes] = await Promise.all([
          admin.from('profiles').select('email, display_name, locale').eq('id', ownerId).single(),
          ctx.project.collective_id
            ? admin.from('collectives').select('name').eq('id', ctx.project.collective_id).single()
            : Promise.resolve({ data: null }),
        ]);

        if (!ownerProfile?.email) return;

        const locale        = ownerProfile.locale || 'hu';
        const memberName    = ctx.profile.display_name || user.email;
        const projectName   = ctx.project.name;
        const workspaceName = collectiveRes.data?.name || projectName;
        const projectUrl    = `${process.env.NEXT_PUBLIC_APP_URL}/projektek/${project_id}`;

        const SUBJECTS = {
          hu: `📓 Új naplóbejegyzés: ${projectName}`,
          de: `📓 Neuer Tagebucheintrag: ${projectName}`,
          en: `📓 New diary entry: ${projectName}`,
        };
        const BODIES = {
          hu: `<p style="margin:0 0 12px"><strong>${escapeHtml(memberName)}</strong> új naplóbejegyzést hozott létre a(z) <strong>${escapeHtml(workspaceName)}</strong> munkaterületen, a(z) <strong>${escapeHtml(projectName)}</strong> projektben.</p><p style="margin:0 0 16px;color:#5A5F68">Tekintsd meg a bejegyzést, és döntsd el, hogy megosztod-e az ügyféllel.</p>`,
          de: `<p style="margin:0 0 12px"><strong>${escapeHtml(memberName)}</strong> hat einen neuen Tagebucheintrag im Arbeitsbereich <strong>${escapeHtml(workspaceName)}</strong> im Projekt <strong>${escapeHtml(projectName)}</strong> erstellt.</p><p style="margin:0 0 16px;color:#5A5F68">Sieh dir den Eintrag an und entscheide, ob du ihn mit dem Kunden teilen möchtest.</p>`,
          en: `<p style="margin:0 0 12px"><strong>${escapeHtml(memberName)}</strong> created a new diary entry in workspace <strong>${escapeHtml(workspaceName)}</strong> in project <strong>${escapeHtml(projectName)}</strong>.</p><p style="margin:0 0 16px;color:#5A5F68">Check the diary entry and decide whether you want to share it with the client.</p>`,
        };

        const subject  = SUBJECTS[locale] || SUBJECTS.hu;
        const bodyHtml = (BODIES[locale] || BODIES.hu) + `<p style="margin:0"><a href="${projectUrl}" style="display:inline-block;padding:10px 20px;background:#263248;color:#fff;border-radius:20px;text-decoration:none;font-weight:700;font-size:14px">${locale === 'de' ? 'Projekt öffnen' : locale === 'en' ? 'Open project' : 'Projekt megnyitása'} →</a></p>`;

        await sendEmail({ to: [ownerProfile.email], subject, html: wrapEmail(bodyHtml, subject) });
      } catch (err) {
        console.error('Diary entry owner notification failed (non-fatal):', err.message);
      }
    })();
  }

  return Response.json({ entry: { ...entry, photos } }, { status: 201 });
}
