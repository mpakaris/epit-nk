import { createAdminClient } from '@/lib/supabase/admin';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { getClientIp } from '@/lib/rateLimit';
import { logAudit } from '@/lib/audit';
import { notifyWebsiteLead } from '@/lib/notifyWebsiteLead';
import { canOfferWebsitePreCheck } from '@/lib/websitePreCheck';

export async function POST(request, { params }) {
  const ip = getClientIp(request);
  const { allowed } = await globalRateLimit(`contact:${ip}`, { limit: 5, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const { slug } = await params;

  let body;
  try { body = await request.json(); }
  catch { return Response.json({ error: 'Érvénytelen kérés' }, { status: 400 }); }

  // Visitor text: strings only, capped
  const cap = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const name = cap(body?.name, 100), email = cap(body?.email, 200), phone = cap(body?.phone, 40), message = cap(body?.message, 2000);
  // A field people never see: only bots fill it. They get the usual answer and nothing is stored.
  if (cap(body?.company_site, 200)) return Response.json({ success: true });
  if (!name) return Response.json({ error: 'Név megadása kötelező' }, { status: 400 });
  if (!email && !phone) {
    return Response.json({ error: 'Email cím vagy telefonszám megadása kötelező' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: website } = await admin
    .from('user_websites')
    .select('id, user_id')
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();

  if (!website) return Response.json({ error: 'Nem található' }, { status: 404 });

  // Per site as well, so changing address does not fill the owner's inbox
  const perSite = await globalRateLimit(`contact-site:${website.id}`, { limit: 20, windowSec: 3600 });
  if (!perSite.allowed) return Response.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

  const lead = { name, email: email || null, phone: phone || null, message: message || null };
  const { data: saved, error } = await admin.from('website_contact_leads').insert({ website_id: website.id, ...lead }).select('id').single();

  if (error) {
    logAudit({ action: 'Website lead save failed', targetType: 'website_lead', details: { error: error.message, slug } });
    return Response.json({ error: 'Az üzenet elküldése nem sikerült. Próbáld újra később.' }, { status: 500 });
  }
  logAudit({ action: 'Website lead received', targetType: 'website_lead', targetId: website.id, targetName: slug, details: { name, has_email: !!email, has_phone: !!phone } });
  await notifyWebsiteLead(admin, website.user_id, lead);
  const precheck = await canOfferWebsitePreCheck(admin, website.user_id);
  return Response.json({ success: true, leadId: saved.id, precheck });
}
