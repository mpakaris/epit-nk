import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';

const CREEM_BASE = process.env.CREEM_API_KEY?.startsWith('creem_test_')
  ? 'https://test-api.creem.io'
  : 'https://api.creem.io';

const TIER_PRODUCT_IDS = {
  s: process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID,
  m: process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_MEDIUM_PRODUCT_ID,
  l: process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_LARGE_PRODUCT_ID,
};

const TIER_SEATS = { xs: 1, s: 3, m: 6, l: 9 };

// POST /api/collectives/[id]/change-plan
// Body: { tier: 's' | 'm' | 'l' }
export async function POST(req, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();

  const { data: callerMembership } = await admin
    .from('collective_members')
    .select('role')
    .eq('collective_id', id)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single();

  if (callerMembership?.role !== 'owner') {
    return Response.json({ error: 'Csak a kollektíva tulajdonosa módosíthatja a csomagot.' }, { status: 403 });
  }

  const { data: collective, error: colErr } = await admin
    .from('collectives')
    .select('id, name, status, collective_tier, is_inclusive, creem_subscription_id')
    .eq('id', id)
    .is('deleted_at', null)
    .single();

  if (colErr || !collective) {
    return Response.json({ error: 'Kollektíva nem található.' }, { status: 404 });
  }

  if (collective.status !== 'active') {
    return Response.json({ error: 'Csak aktív kollektíva csomagja módosítható.' }, { status: 403 });
  }

  if (collective.is_inclusive) {
    return Response.json({ error: 'Az inkluzív kollektíva csomagja nem módosítható.' }, { status: 403 });
  }

  const body = await req.json();
  const { tier } = body;

  if (!['s', 'm', 'l'].includes(tier)) {
    return Response.json({ error: 'Érvénytelen csomag.' }, { status: 400 });
  }

  const productId = TIER_PRODUCT_IDS[tier];
  if (!productId) {
    return Response.json({ error: `${tier.toUpperCase()} csomag termékidentifikátora nincs konfigurálva.` }, { status: 500 });
  }

  // Downgrade check: count active + invited members (excluding owner)
  const newSeatLimit = TIER_SEATS[tier] ?? 0;
  const currentSeatLimit = TIER_SEATS[collective.collective_tier ?? 's'] ?? 0;

  if (newSeatLimit < currentSeatLimit) {
    const { count } = await admin
      .from('collective_members')
      .select('*', { count: 'exact', head: true })
      .eq('collective_id', id)
      .neq('role', 'owner')
      .in('status', ['active', 'invited']);

    if ((count ?? 0) > newSeatLimit) {
      logAudit({
        entityId:   id,
        userId:     user.id,
        action:     'Csomag csökkentése megtagadva — túl sok tag',
        targetType: 'collective',
        targetId:   id,
        targetName: collective.name,
        details:    { current_members: count, allowed: newSeatLimit },
      });
      return Response.json({
        error: 'too_many_members',
        current: count,
        allowed: newSeatLimit,
      }, { status: 422 });
    }
  }

  // Initiate Creem subscription update
  if (!process.env.CREEM_API_KEY) {
    logAudit({ entityId: id, userId: user.id, action: 'Csomag módosítás sikertelen — CREEM_API_KEY hiányzik', targetType: 'collective', targetId: id, details: { tier } });
    return Response.json({ error: 'Fizetési rendszer nincs konfigurálva.' }, { status: 500 });
  }

  if (!collective.creem_subscription_id) {
    return Response.json({ error: 'Ehhez a kollektívához nem tartozik Creem előfizetés.' }, { status: 400 });
  }

  // Resolve real sub_ ID — checkout.completed stores ch_ as placeholder;
  // subscription.active writes the real sub_ ID into the subscriptions table.
  let effectiveSubId = collective.creem_subscription_id;
  if (effectiveSubId?.startsWith('ch_')) {
    const { data: realRow } = await admin
      .from('subscriptions')
      .select('creem_subscription_id')
      .eq('collective_id', id)
      .eq('product_family', 'addon')
      .like('creem_subscription_id', 'sub_%')
      .in('status', ['active', 'trialing', 'scheduled_cancel'])
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (realRow?.creem_subscription_id) {
      effectiveSubId = realRow.creem_subscription_id;
      await admin.from('collectives').update({ creem_subscription_id: effectiveSubId }).eq('id', id);
      console.log('[change-plan] resolved real sub ID:', effectiveSubId);
    }
  }

  // Use the /upgrade endpoint (POST) — Creem does not support PATCH on subscriptions
  const creemRes = await fetch(`${CREEM_BASE}/v1/subscriptions/${effectiveSubId}/upgrade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.CREEM_API_KEY },
    body: JSON.stringify({ product_id: productId, update_behavior: 'proration-charge-immediately' }),
  });

  if (!creemRes.ok) {
    const errBody = await creemRes.json().catch(() => ({}));
    const rawMsg = Array.isArray(errBody.message) ? errBody.message.join(', ') : (errBody.message || String(creemRes.status));
    logAudit({ entityId: id, userId: user.id, action: 'Csomag módosítás sikertelen (Creem hiba)', targetType: 'collective', targetId: id, details: { tier, creem_status: creemRes.status, error: rawMsg, subscription_id: effectiveSubId } });
    console.error('[change-plan] Creem error', creemRes.status, rawMsg);
    const userMsg = rawMsg.toLowerCase().includes('previous change')
      ? 'Az előző csomagváltás még feldolgozás alatt van. Kérjük, várj néhány percet, majd próbáld újra.'
      : 'Creem API hiba. Kérjük, próbáld újra.';
    return Response.json({ error: userMsg }, { status: 502 });
  }

  // Update collective_tier optimistically; webhook will confirm
  await admin.from('collectives').update({ collective_tier: tier }).eq('id', id);

  logAudit({
    entityId:   id,
    userId:     user.id,
    action:     'Kollektíva csomag módosítva',
    targetType: 'collective',
    targetId:   id,
    targetName: collective.name,
    details:    { from_tier: collective.collective_tier, to_tier: tier, subscription_id: effectiveSubId },
  });

  return Response.json({ ok: true, tier });
}
