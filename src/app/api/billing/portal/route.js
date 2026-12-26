import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { billingCustomer } from '@/lib/billingCustomer';
import { creemBase } from '@/lib/personalSubscription';
import { logAudit } from '@/lib/audit';

async function portalLink(customerId) {
  const res = await fetch(`${creemBase()}/v1/customers/billing`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.CREEM_API_KEY },
    body: JSON.stringify({ customer_id: customerId }),
  });
  if (!res.ok) throw new Error(`Creem portal failed: ${res.status}`);
  const data = await res.json();
  const url = data.customer_portal_link || data.portalUrl || data.portal_url || data.url;
  if (!url) throw new Error('Creem portal answered without a link');
  return url;
}

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

  const audit = (action, details) => logAudit({ userId: user.id, userName: user.email, action, targetType: 'payment', details });
  const admin = createAdminClient();

  try {
    const { customerId, remember, refused } = await billingCustomer(admin, user);
    if (refused) {
      console.warn('[billing/portal] refused:', refused);
      audit('Billing portal refused', { reason: refused });
      // One answer for every refusal, so it does not reveal that another account exists
      return NextResponse.json({ error: 'Nincs aktív előfizetés ehhez a fiókhoz.' }, { status: 404 });
    }
    const portalUrl = await portalLink(customerId);
    if (remember) {
      const { error } = await admin.from('profiles').update({ creem_customer_id: customerId }).eq('id', user.id);
      if (error) console.error('[billing/portal] could not store the customer ID:', error.message);
    }
    audit('Billing portal opened');
    return NextResponse.json({ portalUrl });
  } catch (err) {
    console.error('[billing/portal]', err.message);
    audit('Billing portal failed', { reason: err.message });
    return NextResponse.json({ error: 'Nem sikerült megnyitni az előfizetés-kezelő felületet.' }, { status: 502 });
  }
}
