import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { seedCollectiveDocs } from '@/lib/seedCollectiveDocs';
import { checkGate } from '@/lib/checkGate';
import { verifyAddonActivation } from '@/lib/billingPlans';

const CREEM_BASE = process.env.CREEM_API_KEY?.startsWith('creem_test_')
  ? 'https://test-api.creem.io'
  : 'https://api.creem.io';

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

  const { data: tierProfile } = await createAdminClient().from('profiles')
    .select('role, subscription_tier, is_subscription_premium, trial_ends_at')
    .eq('id', user.id).single();
  const gate = checkGate(tierProfile, 'collective_access');
  if (!gate.allowed) return NextResponse.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

  const { subscriptionId, collectiveName } = await request.json();

  if (!subscriptionId) return NextResponse.json({ error: 'subscriptionId kötelező' }, { status: 400 });
  if (!collectiveName?.trim()) return NextResponse.json({ error: 'A kollektíva neve kötelező' }, { status: 400 });

  // Verify with Creem that the subscription is a live collective add-on of this user
  const creemRes = await fetch(`${CREEM_BASE}/v1/subscriptions?subscription_id=${encodeURIComponent(subscriptionId)}`, {
    headers: { 'x-api-key': process.env.CREEM_API_KEY },
  }).catch(() => null);
  const subscription = creemRes?.ok ? await creemRes.json().catch(() => null) : null;
  const verdict = verifyAddonActivation({ subscription, userId: user.id, userEmail: user.email });
  if (!verdict.ok) {
    logAudit({ userId: user.id, action: 'Collective activation blocked', targetType: 'collective', targetId: subscriptionId, details: { reason: verdict.reason } });
    return NextResponse.json({ error: 'Az előfizetés nem ellenőrizhető. Kérjük, próbáld újra később.' }, { status: verdict.status });
  }
  // The size follows the purchased product, never the request body
  const collectiveTier = {
    [process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID]:  's',
    [process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_MEDIUM_PRODUCT_ID]: 'm',
    [process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_LARGE_PRODUCT_ID]:  'l',
  }[verdict.productId];

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('display_name').eq('id', user.id).single();

  // One collective per subscription
  const { data: used, error: usedErr } = await admin.from('collectives')
    .select('id').eq('creem_subscription_id', subscriptionId).limit(1);
  if (usedErr || used?.length)
    return NextResponse.json({ error: 'Ehhez az előfizetéshez már tartozik kollektíva.' }, { status: usedErr ? 500 : 409 });

  const { data: collective, error: createErr } = await admin
    .from('collectives')
    .insert({ id: crypto.randomUUID(), name: collectiveName.trim(), creem_subscription_id: subscriptionId, collective_tier: collectiveTier })
    .select().single();

  if (createErr) {
    console.error('[collectives/activate] DB insert failed:', createErr.message);
    return NextResponse.json({ error: 'Valami hiba történt. Próbáld újra.' }, { status: 500 });
  }

  // Add creator as owner
  const { error: memberErr } = await admin.from('collective_members').insert({
    collective_id: collective.id,
    user_id: user.id,
    role: 'owner',
    status: 'active',
  });

  if (memberErr) {
    console.error('[collectives/activate] member insert failed:', memberErr.message);
  }

  await seedCollectiveDocs(admin, user.id, collective.id);

  logAudit({
    entityId:   collective.id,
    userId:     user.id,
    userName:   profile?.display_name || user.email,
    action:     'Kollektíva aktiválva (Creem)',
    targetType: 'collective',
    targetId:   collective.id,
    targetName: collective.name,
  });

  return NextResponse.json({ collective });
}
