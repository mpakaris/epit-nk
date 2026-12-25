import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkGate } from '@/lib/checkGate';
import { sendEmail } from '@/lib/email';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { logAudit } from '@/lib/audit';
import { aftersalesEmail, cleanFields, hashToken, newToken } from '@/lib/aftersales';

const REVIEW_LINK_DAYS = 90;
const FIELD_ERRORS = {
  kind: 'Érvénytelen kérés',
  googleUrl: 'A link nem Google-értékelési link.',
  percent: 'A kedvezmény 1 és 90 százalék között lehet.',
  days: 'Az érvényesség 1 és 365 nap között lehet.',
};

// Clients are always personal: only their owner writes to them
async function ownClient(clientId) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { fail: Response.json({ error: 'Unauthenticated' }, { status: 401 }) };
  const admin = createAdminClient();
  const { data: client } = clientId
    ? await admin.from('clients').select('*').eq('id', clientId).eq('owner_id', user.id).is('deleted_at', null).maybeSingle()
    : { data: null };
  if (!client) return { fail: Response.json({ error: 'Az ügyfél nem található.' }, { status: 404 }) };
  return { user, admin, client };
}

// GET /api/aftersales?client_id= : the reviews this client has written
export async function GET(request) {
  const { fail, user, admin, client } = await ownClient(new URL(request.url).searchParams.get('client_id'));
  if (fail) return fail;
  const { data, error } = await admin.from('client_reviews')
    .select('id, rating, review_text, display_name, publish_consent, status, submitted_at')
    .eq('owner_id', user.id).eq('client_id', client.id).neq('status', 'requested').is('deleted_at', null)
    .order('submitted_at', { ascending: false });
  // Without migration 218 there are simply none
  return Response.json({ reviews: error ? [] : data });
}

// POST /api/aftersales { clientId, kind, locale, message, googleUrl, percent, days }
export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const { fail, user, admin, client } = await ownClient(body.clientId);
  if (fail) return fail;

  const { data: profile } = await admin.from('profiles')
    .select('role, display_name, company_name, email, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id).single();
  const gate = checkGate(profile, 'aftersales');
  if (!gate.allowed) return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

  const fields = cleanFields(body);
  if (fields.error) return Response.json({ error: FIELD_ERRORS[fields.error] }, { status: 400 });
  if (!client.email) return Response.json({ error: 'Az ügyfélnek nincs e-mail címe.' }, { status: 400 });

  const { allowed } = await globalRateLimit(`aftersales:${user.id}`, { limit: 10, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const from = profile.company_name || profile.display_name || profile.email;
  const audit = { entityId: user.id, userId: user.id, userName: profile.display_name || user.email, targetType: 'client', targetId: client.id, targetName: client.name };

  // The written-review link exists before the email that carries it
  let reviewUrl = '';
  let reviewId = null;
  if (fields.kind === 'review') {
    const token = newToken();
    const { data: row, error } = await admin.from('client_reviews').insert({
      owner_id: user.id, client_id: client.id, token_hash: hashToken(token), locale: fields.locale,
      expires_at: new Date(Date.now() + REVIEW_LINK_DAYS * 86400000).toISOString(),
    }).select('id').single();
    if (error) {
      logAudit({ ...audit, action: 'Aftersales email failed', details: { kind: fields.kind, error: error.message } });
      return Response.json({ error: 'Az e-mail küldése nem sikerült.' }, { status: 500 });
    }
    reviewId = row.id;
    reviewUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'https://okosszaki.hu'}/ertekeles/${token}`;
  }

  const { subject, html } = aftersalesEmail({ fields, from, clientName: client.name, reviewUrl });
  try {
    await sendEmail({
      to: client.email, subject, html, replyTo: profile.email, fromName: from, noBcc: true,
      userId: user.id, templateKey: `aftersales_${fields.kind}`, locale: fields.locale, metadata: { client_id: client.id },
    });
  } catch (err) {
    if (reviewId) await admin.from('client_reviews').update({ deleted_at: new Date().toISOString() }).eq('id', reviewId);
    logAudit({ ...audit, action: 'Aftersales email failed', details: { kind: fields.kind, error: err.message } });
    return Response.json({ error: 'Az e-mail küldése nem sikerült.' }, { status: 502 });
  }

  logAudit({ ...audit, action: 'Aftersales email sent', details: { kind: fields.kind, ...(fields.percent && { percent: fields.percent, days: fields.days }) } });
  return Response.json({ sent: true });
}
