import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { resolveEffectiveUserId } from '@/lib/godMode';
import { applyDowngradeLock, clearDowngradeLock, freezeInclusiveCollective, unfreezeInclusiveCollective } from '@/lib/downgradeLock';
import { getEffectiveTier, isEffectivePremium } from '@/lib/subscriptionLimits';

// True when any live personal document matches the extra filter.
async function countPersonalDocs(admin, userId, filter) {
  const results = await Promise.all(
    ['surveys', 'quotes', 'projects'].map(table =>
      filter(admin.from(table)
        .select('id', { count: 'exact', head: true })
        .eq('owner_id', userId)
        .is('collective_id', null)
        .is('deleted_at', null))
    )
  );
  return results.some(r => (r.count || 0) > 0);
}


export async function GET(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  // ?real=1 → always return the caller's own profile (used by AppContext init
  // so SA's role is not overwritten by the impersonated user's role on reload).
  const url = new URL(request.url);
  const real = url.searchParams.get('real');
  const effectiveUserId = real ? user.id : await resolveEffectiveUserId(request, user, admin);

  let { data: profile, error } = await admin
    .from('profiles')
    .select('*')
    .eq('id', effectiveUserId)
    .maybeSingle();

  if (error) return Response.json({ error: error.message }, { status: 500 });

  // Trigger may have failed silently — auto-create a basic profile (only for the real user, not impersonation)
  if (!profile && effectiveUserId === user.id) {
    const displayName = user.user_metadata?.full_name || user.user_metadata?.name || user.email.split('@')[0];
    const { data: created, error: createErr } = await admin
      .from('profiles')
      .insert({
        id: user.id,
        email: user.email,
        display_name: displayName,
        role: 'user',
        must_change_password: false,
        subscription_tier: 'trial',
        trial_ends_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .select('*')
      .single();
    if (createErr) return Response.json({ error: createErr.message }, { status: 500 });
    profile = created;
  }

  if (!profile) return Response.json({ error: 'Profile not found' }, { status: 404 });

  // Lock catch-up — only for the caller's own profile, never for an impersonated user.
  const tier = getEffectiveTier(profile);
  const isSelf = effectiveUserId === user.id && profile.role !== 'superadmin';
  const trialExpired = profile.subscription_tier === 'trial' &&
    !!profile.trial_ends_at && new Date(profile.trial_ends_at) < new Date();

  // Free (including an expired trial): lock non-seed personal docs that are still writable.
  // Only an explicit 'free' tier or a dated, expired trial qualifies — never unclear data.
  if (isSelf && tier === 'free' && (profile.subscription_tier === 'free' || trialExpired)) {
    if (await countPersonalDocs(admin, user.id, q => q.eq('is_seed', false).eq('is_read_only', false))) {
      await applyDowngradeLock(user.id, admin);
    } else if (trialExpired) {
      await freezeInclusiveCollective(user.id, admin);
    }
  }

  // Basic: documents are unlimited, so release any that were locked earlier.
  // Collectives stay Premium-only: the inclusive one is frozen, never unfrozen here.
  if (isSelf && tier === 'basic') {
    if (await countPersonalDocs(admin, user.id, q => q.eq('is_read_only', true))) {
      await clearDowngradeLock(user.id, admin, 'basic_catch_up');
    }
    await freezeInclusiveCollective(user.id, admin);
  }

  // Lazy unlock catch-up: Premium users who bypassed the normal re-grant flow (e.g. SA tier toggle,
  // or clearDowngradeLock failed silently) may still have is_read_only=true personal docs or a
  // frozen inclusive collective. Clear both stale states so the UI reflects correct state on next load.
  if (
    isEffectivePremium(profile) &&
    effectiveUserId === user.id
  ) {
    const [lockedCounts, inclusiveMembershipsRes] = await Promise.all([
      Promise.all(
        ['surveys', 'quotes', 'projects'].map(table =>
          admin.from(table)
            .select('id', { count: 'exact', head: true })
            .eq('owner_id', user.id)
            .is('collective_id', null)
            .is('deleted_at', null)
            .eq('is_read_only', true)
        )
      ),
      admin.from('collective_members')
        .select('collective_id, collectives(is_inclusive, status)')
        .eq('user_id', user.id)
        .eq('role', 'owner')
        .eq('status', 'active'),
    ]);
    if (lockedCounts.some(r => (r.count || 0) > 0)) {
      await clearDowngradeLock(user.id, admin);
    }
    const hasStuckInclusive = (inclusiveMembershipsRes.data || [])
      .some(m => m.collectives?.is_inclusive && m.collectives?.status !== 'active');
    if (hasStuckInclusive) {
      await unfreezeInclusiveCollective(user.id, admin);
    }
  }

  // Return collective memberships for the context switcher
  const { data: membershipsRaw } = await admin
    .from('collective_members')
    .select('collective_id, role, status, collectives(id, name, status, collective_tier, is_inclusive, color_slot, creem_subscription_id, subscription_status, subscription_period_end)')
    .eq('user_id', effectiveUserId)
    .eq('status', 'active');

  const collectives = (membershipsRaw || []).filter(m => m.collectives && m.collectives.status !== 'deleted').map(m => ({
    collective_id:  m.collective_id,
    role:           m.role,
    name:           m.collectives?.name || null,
    status:         m.collectives?.status ?? 'active',
    collective_tier: m.collectives?.collective_tier ?? null,
    is_inclusive:   m.collectives?.is_inclusive ?? false,
    color_slot:     m.collectives?.color_slot ?? null,
  }));

  // Return owned collective subscriptions for the subscription management panel.
  // Includes inclusive collectives (shown as "included in Premium") and paid ones.
  const rawCollectiveSubs = (membershipsRaw || [])
    .filter(m => m.role === 'owner' && m.collectives)
    .filter(m => m.collectives.is_inclusive || m.collectives.creem_subscription_id);

  // Backfill missing period_end: fetch from Creem for paid active collectives where it's null.
  // Fire-and-forget updates so the UI always has fresh data after first activation.
  const CREEM_BASE = process.env.CREEM_API_KEY?.startsWith('creem_test_')
    ? 'https://test-api.creem.io' : 'https://api.creem.io';

  const needsBackfill = rawCollectiveSubs.filter(m =>
    !m.collectives.is_inclusive &&
    m.collectives.creem_subscription_id?.startsWith('sub_') &&
    !m.collectives.subscription_period_end &&
    m.collectives.subscription_status === 'active'
  );
  for (const m of needsBackfill) {
    try {
      const r = await fetch(`${CREEM_BASE}/v1/subscriptions?subscription_id=${m.collectives.creem_subscription_id}`, {
        headers: { 'x-api-key': process.env.CREEM_API_KEY },
      });
      if (r.ok) {
        const sub = await r.json();
        // Try every field name variant Creem uses across API versions
        const rawEnd =
          sub?.current_period_end_date ??
          sub?.next_transaction_date ??
          sub?.currentPeriodEnd ??
          sub?.currentPeriodEndDate ??
          sub?.nextTransactionDate ??
          sub?.current_period_end ??
          sub?.period_end ??
          sub?.periodEnd ??
          null;
        if (rawEnd) {
          const iso = new Date(typeof rawEnd === 'number' ? rawEnd * 1000 : rawEnd).toISOString();
          m.collectives.subscription_period_end = iso;
          admin.from('collectives').update({ subscription_period_end: iso }).eq('id', m.collective_id).then(() => {});
          console.log('[profile/backfill] stored period_end:', iso, 'for collective:', m.collective_id);
        } else {
          console.warn('[profile/backfill] no period_end found in Creem response for', m.collectives.creem_subscription_id);
        }
      } else {
        console.warn('[profile/backfill] Creem fetch failed:', r.status, 'for', m.collectives.creem_subscription_id);
      }
    } catch (e) {
      console.error('[profile/backfill] error:', e.message);
    }
  }

  const ownedCollectiveSubs = rawCollectiveSubs.map(m => ({
    collective_id:             m.collective_id,
    name:                      m.collectives.name,
    collective_tier:           m.collectives.collective_tier,
    creem_subscription_id:     m.collectives.creem_subscription_id ?? null,
    subscription_status:       m.collectives.subscription_status ?? 'active',
    subscription_period_end:   m.collectives.subscription_period_end ?? null,
    is_inclusive:              m.collectives.is_inclusive ?? false,
  }));

  // Return the active premium subscription (for status display in /profil)
  // Prefer real subscription IDs (sub_...) over checkout IDs (ch_...) — checkout.completed
  // stores the checkout ID as a placeholder; subscription.active writes the real sub ID.
  const { data: premiumSub } = await admin
    .from('subscriptions')
    .select('creem_subscription_id, product_family, status, period_end, created_at')
    .eq('user_id', effectiveUserId)
    .in('product_family', ['premium', 'bundle'])
    .in('status', ['active', 'trialing', 'scheduled_cancel', 'paused', 'past_due'])
    .like('creem_subscription_id', 'sub_%')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  // Fallback 1: no sub_ found — try ch_ as last resort (subscription.active may not have fired yet)
  let resolvedPremiumSub = premiumSub;
  if (!resolvedPremiumSub) {
    const { data: checkoutSub } = await admin
      .from('subscriptions')
      .select('creem_subscription_id, product_family, status, period_end, created_at')
      .eq('user_id', effectiveUserId)
      .in('product_family', ['premium', 'bundle'])
      .in('status', ['active', 'trialing', 'scheduled_cancel', 'paused', 'past_due'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (checkoutSub) resolvedPremiumSub = checkoutSub;
  }

  // Fallback 2: profile shows premium but no active sub row found — look regardless of status
  if (!resolvedPremiumSub && profile?.subscription_tier === 'premium') {
    const { data: anySub } = await admin
      .from('subscriptions')
      .select('creem_subscription_id, product_family, status, period_end, created_at')
      .eq('user_id', effectiveUserId)
      .in('product_family', ['premium', 'bundle'])
      .like('creem_subscription_id', 'sub_%')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (anySub) resolvedPremiumSub = { ...anySub, status: 'active' };
  }

  return Response.json({ profile, collectives, premiumSub: resolvedPremiumSub, ownedCollectiveSubs });
}

export async function PATCH(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const body = await request.json();
  const admin = createAdminClient();

  // Password-reset acknowledgement (internal flag)
  if (Object.keys(body).length === 1 && body.must_change_password === false) {
    const { error } = await admin.from('profiles').update({ must_change_password: false }).eq('id', user.id);
    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ success: true });
  }

  // Onboarding: locale (always writable) + currency (write-once)
  if ('locale' in body || 'currency' in body) {
    const { data: current } = await admin.from('profiles').select('currency, locale, display_name').eq('id', user.id).single();
    const onboardingUpdate = {};
    const VALID_LOCALES = ['hu', 'de', 'en'];
    const VALID_CURRENCIES = ['HUF', 'EUR', 'GBP', 'USD'];
    if ('locale' in body && VALID_LOCALES.includes(body.locale)) onboardingUpdate.locale = body.locale;
    if ('currency' in body && VALID_CURRENCIES.includes(body.currency) && !current?.currency) {
      onboardingUpdate.currency = body.currency;
    }
    if (Object.keys(onboardingUpdate).length > 0) {
      const { data, error } = await admin.from('profiles').update(onboardingUpdate).eq('id', user.id).select().single();
      if (error) return Response.json({ error: error.message }, { status: 500 });
      return Response.json({ profile: data });
    }
    return Response.json({ success: true });
  }

  // Letterhead / profile info update
  const allowed = ['display_name', 'first_name', 'last_name', 'company_name', 'street', 'street_number', 'zip', 'city', 'tax_number', 'default_tax_percent',
                   'phone', 'bank_account', 'bank_name', 'iban', 'bic', 'offer_validity_days', 'offer_terms_text',
                   'payment_deadline_days', 'payment_method', 'deposit_percent', 'warranty_months'];
  const update = {};
  for (const k of allowed) if (k in body) update[k] = body[k] ?? null;
  if (Object.keys(update).length === 0)
    return Response.json({ error: 'No updatable fields' }, { status: 400 });

  const { data, error } = await admin.from('profiles').update(update).eq('id', user.id).select().single();
  if (error) return Response.json({ error: error.message }, { status: 500 });

  logAudit({
    entityId: user.id,
    userId: user.id,
    userName: data.display_name || user.email,
    action: 'Profil módosítva',
    targetType: 'user',
    targetId: user.id,
    targetName: data.display_name || user.email,
    details: { fields: Object.keys(update) },
  });

  return Response.json({ profile: data });
}
