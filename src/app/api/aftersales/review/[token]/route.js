// Public: the client writes a review through the link in the email.
import { createAdminClient } from '@/lib/supabase/admin';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { logAudit } from '@/lib/audit';
import { createNotification } from '@/lib/notificationService';
import { hashToken } from '@/lib/aftersales';

const NOTIFICATION = { hu: 'Új vélemény érkezett', de: 'Neue Bewertung erhalten', en: 'New review received' };

async function openRequest(request, token) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const { allowed } = await globalRateLimit(`review:${ip}`, { limit: 20, windowSec: 3600 });
  if (!allowed) return { fail: Response.json({ error: 'rate' }, { status: 429 }) };

  const admin = createAdminClient();
  const { data: review } = await admin.from('client_reviews').select('id, owner_id, client_id, locale, status, expires_at')
    .eq('token_hash', hashToken(token)).is('deleted_at', null).maybeSingle();
  if (!review || (review.status === 'requested' && new Date(review.expires_at) < new Date()))
    return { fail: Response.json({ error: 'invalid' }, { status: 404 }) };

  const { data: owner } = await admin.from('profiles').select('display_name, company_name, locale').eq('id', review.owner_id).single();
  return { admin, review, owner };
}

export async function GET(request, { params }) {
  const { fail, review, owner } = await openRequest(request, (await params).token);
  if (fail) return fail;
  return Response.json({
    locale: review.locale,
    contractor: owner?.company_name || owner?.display_name || '',
    done: review.status !== 'requested',
  });
}

export async function POST(request, { params }) {
  const { fail, admin, review, owner } = await openRequest(request, (await params).token);
  if (fail) return fail;

  const body = await request.json().catch(() => ({}));
  const rating = Number(body.rating);
  const text = String(body.text || '').trim().slice(0, 1000);
  const name = String(body.name || '').trim().slice(0, 80);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !text) return Response.json({ error: 'incomplete' }, { status: 400 });

  // One answer per link
  const { data: saved, error } = await admin.from('client_reviews')
    .update({ rating, review_text: text, display_name: name, publish_consent: body.publish === true, status: 'submitted', submitted_at: new Date().toISOString() })
    .eq('id', review.id).eq('status', 'requested').select('id');
  if (error) return Response.json({ error: 'failed' }, { status: 500 });
  if (!saved?.length) return Response.json({ error: 'done' }, { status: 409 });

  try {
    await createNotification(admin, {
      userId: review.owner_id, type: 'info', title: NOTIFICATION[owner?.locale] || NOTIFICATION.hu,
      body: `${'★'.repeat(rating)} ${name}`.trim(), link: review.client_id ? `/ugyfelek/${review.client_id}` : null,
      sourceType: 'client_review', sourceId: review.id,
    });
  } catch { /* the review is saved; the notification is extra */ }

  logAudit({ entityId: review.owner_id, userId: review.owner_id, userName: name || 'client', action: 'Client submitted a review', targetType: 'client_review', targetId: review.id });
  return Response.json({ ok: true });
}
