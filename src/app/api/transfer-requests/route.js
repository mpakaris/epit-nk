import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { notifyTransfer } from '@/lib/transferMail';
import { moveCard, cardHasPendingTransfer } from '@/lib/moveCard';
import { checkCollectiveStatus } from '@/lib/collectiveGuard';
import { checkGate } from '@/lib/checkGate';

const TABLE_MAP  = { project: 'projects', quote: 'quotes', survey: 'surveys' };
const TITLE_FIELD = { project: 'name',    quote: 'title',  survey: 'title'   };

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { document_type, document_id, collective_id } = await request.json();

  if (!document_type || !document_id || !collective_id)
    return Response.json({ error: 'Hiányzó adatok.' }, { status: 400 });
  if (!TABLE_MAP[document_type])
    return Response.json({ error: 'Érvénytelen dokumentumtípus.' }, { status: 400 });

  // Verify document exists, belongs to user, and is currently personal
  const titleField = TITLE_FIELD[document_type];
  const { data: doc } = await admin
    .from(TABLE_MAP[document_type])
    .select(`id, owner_id, collective_id, job_id, is_seed, is_read_only, ${titleField}`)
    .eq('id', document_id)
    .is('deleted_at', null)
    .maybeSingle();

  if (!doc) return Response.json({ error: 'A dokumentum nem található.' }, { status: 404 });
  if (doc.owner_id !== user.id)
    return Response.json({ error: 'Nincs jogosultságod ehhez a dokumentumhoz.' }, { status: 403 });
  if (doc.collective_id)
    return Response.json({ error: 'A dokumentum már kollektívában van.' }, { status: 400 });
  const { data: tierProfile } = await admin.from('profiles')
    .select('role, subscription_tier, is_subscription_premium, trial_ends_at')
    .eq('id', user.id).single();
  const gate = checkGate(tierProfile, 'collective_access');
  if (!gate.allowed) return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

  if (doc.is_seed || doc.is_read_only)
    return Response.json({ error: 'A mintadokumentum és a csak olvasható dokumentum nem helyezhető át.' }, { status: 403 });

  // Get user's role in the target collective
  const { data: membership } = await admin
    .from('collective_members')
    .select('role')
    .eq('user_id', user.id)
    .eq('collective_id', collective_id)
    .eq('status', 'active')
    .maybeSingle();

  if (!membership)
    return Response.json({ error: 'Nem vagy tagja ennek a kollektívának.' }, { status: 403 });

  const frozen = await checkCollectiveStatus(admin, collective_id);
  if (frozen) return frozen;

  const docTitle = doc[titleField] || 'Névtelen dokumentum';

  if (membership.role === 'owner') {
    // Direct move — it stays theirs, the whole card goes into the team
    const refused = await moveCard(admin, { table: TABLE_MAP[document_type], documentId: document_id, from: user.id, to: user.id, collectiveId: collective_id });
    if (refused) return refused;

    const { data: prof } = await admin.from('profiles').select('display_name').eq('id', user.id).single();
    logAudit({
      entityId:   collective_id,
      userId:     user.id,
      userName:   prof?.display_name || user.email,
      action:     'Dokumentum áthelyezve kollektívába',
      targetType: document_type,
      targetId:   document_id,
      targetName: docTitle,
      details:    { collective_id },
    });

    return Response.json({ moved: true });
  }

  // Contributor — check for existing pending request
  if (await cardHasPendingTransfer(admin, doc.job_id, document_id))
    return Response.json({ error: 'Már van folyamatban lévő áthelyezési kérelem ehhez a projekthez.' }, { status: 400 });

  // Attempt cap: max 2 rejections/expirations per document
  const { data: pastAttempts } = await admin
    .from('transfer_requests')
    .select('id, status, resolved_at')
    .eq('document_type', document_type)
    .eq('document_id', document_id)
    .in('status', ['rejected', 'transfer_expired'])
    .order('resolved_at', { ascending: false });

  const attempts = pastAttempts || [];
  if (attempts.length >= 2)
    return Response.json({ error: 'Ez a dokumentum elérte az áthelyezési kísérletek maximális számát (2). Nem küldhető be újra.' }, { status: 400 });

  // 3-day cooling period after last rejection
  if (attempts.length > 0 && attempts[0].resolved_at) {
    const coolUntil = new Date(attempts[0].resolved_at);
    coolUntil.setDate(coolUntil.getDate() + 3);
    if (new Date() < coolUntil) {
      const daysLeft = Math.ceil((coolUntil - new Date()) / 86400000);
      return Response.json({ error: `Visszautasítás után 3 napot kell várni az újbóli beküldés előtt. Még ${daysLeft} nap van hátra.` }, { status: 429 });
    }
  }

  const { data: req, error } = await admin
    .from('transfer_requests')
    .insert({ document_type, document_id, document_title: docTitle, from_user_id: user.id, collective_id })
    .select()
    .single();

  if (error) return Response.json({ error: 'Hiba a kérelem létrehozásakor.' }, { status: 500 });

  const { data: prof } = await admin.from('profiles').select('display_name').eq('id', user.id).single();
  logAudit({
    entityId:   collective_id,
    userId:     user.id,
    userName:   prof?.display_name || user.email,
    action:     'Áthelyezési kérelem elküldve',
    targetType: document_type,
    targetId:   document_id,
    targetName: docTitle,
    details:    { request_id: req.id, collective_id },
  });

  await notifyTransfer(admin, 'requested', req);

  return Response.json({ requested: true, request: req });
}

export async function GET(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { searchParams } = new URL(request.url);

  // Outgoing mode: return the current user's own pending requests (for locking their docs)
  if (searchParams.get('outgoing') === 'true') {
    const { data: requests } = await admin
      .from('transfer_requests')
      .select('*')
      .eq('from_user_id', user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    return Response.json({ requests: requests || [] });
  }

  // Default (incoming): pending requests for collectives this user owns
  const { data: owned } = await admin
    .from('collective_members')
    .select('collective_id')
    .eq('user_id', user.id)
    .eq('role', 'owner')
    .eq('status', 'active');

  if (!owned || owned.length === 0) return Response.json({ requests: [] });

  const ownedIds = owned.map(m => m.collective_id);

  const { data: requests } = await admin
    .from('transfer_requests')
    .select('*')
    .in('collective_id', ownedIds)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (!requests || requests.length === 0) return Response.json({ requests: [] });

  const fromUserIds = [...new Set(requests.map(r => r.from_user_id))];
  const { data: requesters } = await admin
    .from('profiles')
    .select('id, display_name, email')
    .in('id', fromUserIds);

  const requesterMap = Object.fromEntries((requesters || []).map(p => [p.id, p]));
  const enriched = requests.map(r => ({ ...r, requester: requesterMap[r.from_user_id] || null }));

  return Response.json({ requests: enriched });
}
