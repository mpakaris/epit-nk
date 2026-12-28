import { escapeHtml } from '@/lib/escapeHtml';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { wrapEmail } from '@/lib/emailTemplates';
import { logAudit } from '@/lib/audit';
import { ownsSubscription } from '@/lib/subscriptionOwnership';
import { cancelCascades } from '@/lib/billingPlans';

const CREEM_BASE = process.env.CREEM_API_KEY?.startsWith('creem_test_')
  ? 'https://test-api.creem.io'
  : 'https://api.creem.io';

/**
 * Calculate the next billing date from the subscription start date.
 * Billing day = same day-of-month as the start date, every month.
 * If that day has already passed this month, the next billing is next month.
 */
function calcNextBillingDate(subscriptionStartIso) {
  const start = new Date(subscriptionStartIso);
  const billingDay = start.getDate();
  const now = new Date();

  const clampedDay = (year, month) =>
    Math.min(billingDay, new Date(year, month + 1, 0).getDate());

  let year = now.getFullYear();
  let month = now.getMonth();
  let day = clampedDay(year, month);
  let candidate = new Date(year, month, day, 0, 0, 0);

  // If today is on or after the billing date, next billing is next month
  if (candidate <= now) {
    month += 1;
    if (month > 11) { month = 0; year += 1; }
    day = clampedDay(year, month);
    candidate = new Date(year, month, day, 0, 0, 0);
  }

  return candidate;
}

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

  const { subscriptionId, collectiveId } = await request.json();
  if (!subscriptionId) return NextResponse.json({ error: 'subscriptionId kötelező' }, { status: 400 });

  const admin = createAdminClient();

  // Verify ownership + fetch collective created_at for billing-date calculation
  let collectiveCreatedAt = null;
  if (collectiveId) {
    const { data: member } = await admin
      .from('collective_members')
      .select('role')
      .eq('collective_id', collectiveId)
      .eq('user_id', user.id)
      .single();
    if (member?.role !== 'owner') {
      return NextResponse.json({ error: 'Csak a kollektíva tulajdonosa mondhatja le az előfizetést.' }, { status: 403 });
    }

    const { data: col } = await admin
      .from('collectives')
      .select('created_at')
      .eq('id', collectiveId)
      .single();
    collectiveCreatedAt = col?.created_at ?? null;
  }

  if (!(await ownsSubscription(admin, { userId: user.id, subscriptionId, collectiveId }))) {
    logAudit({ userId: user.id, userName: user.email, action: 'Subscription cancel blocked — not owner', targetType: 'payment', targetId: subscriptionId });
    return NextResponse.json({ error: 'Ez az előfizetés nem a tiéd.' }, { status: 403 });
  }

  // Which plan is being cancelled decides the fallback and the cascade. Unknown = stop.
  let rows = [];
  if (!collectiveId) {
    const { data, error } = await admin.from('subscriptions')
      .select('creem_subscription_id, product_family, status, period_end')
      .eq('user_id', user.id).is('collective_id', null);
    if (error) {
      logAudit({ userId: user.id, userName: user.email, action: 'Subscription cancel failed', targetType: 'payment', targetId: subscriptionId, details: { error: error.message } });
      return NextResponse.json({ error: 'Lemondás sikertelen. Próbáld újra később.' }, { status: 500 });
    }
    rows = data || [];
  }
  const family = rows.find(r => r.creem_subscription_id === subscriptionId)?.product_family;
  const isBasic = family === 'basic';

  // ── Helper: resolve the real Creem subscription ID ────────────────────────
  // checkout.completed stores the checkout ID (ch_xxx) in creem_subscription_id.
  // subscription.active writes the real sub ID into the subscriptions table with
  // a collective_id FK. Look it up from there — no Creem API call needed.
  async function resolveRealSubscriptionId() {
    if (!collectiveId) return null;
    const { data: row } = await admin
      .from('subscriptions')
      .select('creem_subscription_id')
      .eq('collective_id', collectiveId)
      .eq('product_family', 'addon')
      .in('status', ['active', 'trialing', 'scheduled_cancel'])
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const id = row?.creem_subscription_id;
    return (id && !id.startsWith('ch_')) ? id : null;
  }

  async function cancelOnCreem(subId) {
    return fetch(`${CREEM_BASE}/v1/subscriptions/${subId}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.CREEM_API_KEY },
      body: JSON.stringify({ mode: 'scheduled' }),
    });
  }

  let effectiveSubId = subscriptionId;
  let res = await cancelOnCreem(effectiveSubId);
  let errorBody = null;

  // If first attempt fails, read error once and retry with the real sub_ ID if needed
  if (!res.ok) {
    errorBody = await res.json().catch(() => ({}));
    const errMsg = Array.isArray(errorBody.message) ? errorBody.message.join(', ') : (errorBody.message || '');
    const isNotFound = errMsg.toLowerCase().includes('does not exist') || errMsg.toLowerCase().includes('not found');

    if (isNotFound) {
      // Collective: resolve real sub_ ID via collectives table
      if (collectiveId) {
        console.log('[subscriptions/cancel] collective ch_ ID, resolving real sub ID…');
        const realId = await resolveRealSubscriptionId();
        if (realId) {
          await admin.from('collectives').update({ creem_subscription_id: realId }).eq('id', collectiveId);
          effectiveSubId = realId;
          res = await cancelOnCreem(effectiveSubId);
          errorBody = null;
        }
      }

      // Premium (no collectiveId): find any sub_ row for this user
      if (!collectiveId) {
        console.log('[subscriptions/cancel] personal ch_ ID, finding real sub_ row…');
        const { data: realRow } = await admin
          .from('subscriptions')
          .select('creem_subscription_id')
          .eq('user_id', user.id)
          .in('product_family', isBasic ? ['basic'] : ['premium', 'bundle'])
          .like('creem_subscription_id', 'sub_%')
          .in('status', ['active', 'trialing', 'scheduled_cancel'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (realRow?.creem_subscription_id) {
          effectiveSubId = realRow.creem_subscription_id;
          res = await cancelOnCreem(effectiveSubId);
          errorBody = null;
        }
      }
    }
  }

  if (!res.ok) {
    const err = errorBody || await res.json().catch(() => ({}));
    const msg = Array.isArray(err.message) ? err.message.join(', ') : (err.message || 'Lemondás sikertelen');
    console.error('[subscriptions/cancel] Creem error', res.status, msg);

    // Subscription already canceled/expired in Creem — sync our DB and return friendly message
    if (res.status === 400 && msg.toLowerCase().includes('canceled')) {
      await admin.from('subscriptions')
        .update({ status: 'canceled', updated_at: new Date().toISOString() })
        .eq('creem_subscription_id', effectiveSubId);
      logAudit({ userId: user.id, userName: user.email, action: 'Subscription cancel skipped — already canceled in Creem', targetType: 'payment', targetId: effectiveSubId, details: { creem_status: res.status } });
      return NextResponse.json({ error: 'Az előfizetés már korábban lemondásra került. Nyisd újra az előfizetési lapot a friss állapot megtekintéséhez.' }, { status: 400 });
    }

    // Translate common Creem error messages to Hungarian
    const msgHU = msg.toLowerCase().includes('does not exist') || msg.toLowerCase().includes('not found')
      ? 'Az előfizetés nem található a fizetési rendszerben. Kérjük, töltsd újra az oldalt és próbáld újra.'
      : msg.toLowerCase().includes('already canceled')
        ? 'Az előfizetés már lemondásra került.'
        : msg;

    logAudit({ userId: user.id, userName: user.email, action: 'Subscription cancel failed', targetType: 'payment', targetId: effectiveSubId, details: { error: msg, creem_status: res.status, collective_id: collectiveId || null } });
    return NextResponse.json({ error: msgHU }, { status: res.status });
  }

  const sub = await res.json().catch(() => ({}));

  // Try Creem response fields first (actual field names: current_period_end_date, next_transaction_date)
  let periodEnd =
    sub?.current_period_end_date ??
    sub?.next_transaction_date   ??
    sub?.currentPeriodEnd        ??
    sub?.current_period_end      ??
    sub?.periodEnd               ??
    sub?.period_end              ??
    sub?.cancelAt                ??
    sub?.cancel_at               ??
    null;

  // If Creem didn't include it, try fetching the subscription
  if (!periodEnd) {
    const subRes = await fetch(`${CREEM_BASE}/v1/subscriptions?subscription_id=${effectiveSubId}`, {
      headers: { 'x-api-key': process.env.CREEM_API_KEY },
    });
    if (subRes.ok) {
      const subData = await subRes.json();
      periodEnd =
        subData?.current_period_end_date ??
        subData?.next_transaction_date   ??
        subData?.currentPeriodEnd        ??
        subData?.current_period_end      ??
        subData?.periodEnd               ??
        subData?.period_end              ??
        subData?.cancelAt                ??
        subData?.cancel_at               ??
        null;
    }
  }

  // Last resort: calculate from subscription start date (billing day repeats monthly)
  let periodEndIso = null;
  if (periodEnd) {
    periodEndIso = new Date(typeof periodEnd === 'number' ? periodEnd * 1000 : periodEnd).toISOString();
    console.log('[subscriptions/cancel] period end from Creem:', periodEndIso);
  } else if (collectiveCreatedAt) {
    const calculated = calcNextBillingDate(collectiveCreatedAt);
    periodEndIso = calculated.toISOString();
    console.log('[subscriptions/cancel] period end calculated from start date:', periodEndIso, '(billing day:', new Date(collectiveCreatedAt).getDate(), ')');
  }

  if (collectiveId) {
    const update = { subscription_status: 'scheduled_cancel' };
    if (periodEndIso) update.subscription_period_end = periodEndIso;
    const { error: dbErr } = await admin.from('collectives').update(update).eq('id', collectiveId);
    if (dbErr) console.warn('[subscriptions/cancel] collective DB update skipped:', dbErr.message);

    const { data: colInfo } = await admin.from('collectives').select('name').eq('id', collectiveId).single();
    logAudit({
      entityId: collectiveId,
      userId: user.id,
      userName: user.email,
      action: 'Collective subscription cancelled',
      targetType: 'collective',
      targetId: collectiveId,
      targetName: colInfo?.name || collectiveId,
      details: { period_end: periodEndIso },
    });
  } else {
    // Premium subscription cancel — update subscriptions table
    const update = { status: 'scheduled_cancel', updated_at: new Date().toISOString() };
    if (periodEndIso) update.period_end = periodEndIso;
    const { error: dbErr } = await admin.from('subscriptions').update(update).eq('creem_subscription_id', effectiveSubId);
    if (dbErr) console.warn('[subscriptions/cancel] subscriptions DB update skipped:', dbErr.message);
    // is_subscription_premium stays true — user retains access until period_end

    // Cascade: cancel all active collective subscriptions owned by this user
    const { data: ownerProfile } = await admin
      .from('profiles')
      .select('display_name')
      .eq('id', user.id)
      .single();
    const ownerName = ownerProfile?.display_name || 'A tulajdonos';

    // Find collectives owned by this user via collective_members
    const { data: ownedMemberships } = await admin
      .from('collective_members')
      .select('collective_id')
      .eq('user_id', user.id)
      .eq('role', 'owner')
      .eq('status', 'active');

    const ownedIds = cancelCascades({ family, subscriptionId: effectiveSubId, rows })
      ? (ownedMemberships || []).map(m => m.collective_id)
      : [];

    const { data: activeCollectives } = ownedIds.length > 0
      ? await admin
          .from('collectives')
          .select('id, name, creem_subscription_id, created_at')
          .in('id', ownedIds)
          .in('subscription_status', ['active', 'trialing'])
          .not('creem_subscription_id', 'is', null)
      : { data: [] };

    const canceledCollectives = [];

    for (const col of (activeCollectives || [])) {
      try {
        const colRes = await fetch(`${CREEM_BASE}/v1/subscriptions/${col.creem_subscription_id}/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.CREEM_API_KEY },
          body: JSON.stringify({ mode: 'scheduled' }),
        });

        let colPeriodEnd = null;
        if (colRes.ok) {
          const colSub = await colRes.json().catch(() => ({}));
          const raw = colSub?.current_period_end_date ?? colSub?.next_transaction_date ?? colSub?.currentPeriodEnd ?? colSub?.current_period_end ?? colSub?.periodEnd ?? colSub?.period_end ?? null;
          colPeriodEnd = raw ? new Date(typeof raw === 'number' ? raw * 1000 : raw).toISOString() : null;
        } else {
          console.warn('[subscriptions/cancel] collective cancel failed:', col.id, colRes.status);
        }

        if (!colPeriodEnd && col.created_at) {
          colPeriodEnd = calcNextBillingDate(col.created_at).toISOString();
        }

        const colUpdate = { subscription_status: 'scheduled_cancel' };
        if (colPeriodEnd) colUpdate.subscription_period_end = colPeriodEnd;
        await admin.from('collectives').update(colUpdate).eq('id', col.id);

        canceledCollectives.push({ name: col.name, period_end: colPeriodEnd });

        // Notify active members (non-owner)
        const { data: members } = await admin
          .from('collective_members')
          .select('profiles(email)')
          .eq('collective_id', col.id)
          .eq('status', 'active')
          .neq('role', 'owner');

        const periodStr = colPeriodEnd
          ? new Date(colPeriodEnd).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' })
          : null;

        for (const m of (members || [])) {
          const memberEmail = m.profiles?.email;
          if (!memberEmail) continue;
          sendEmail({
            to: memberEmail,
            subject: `${col.name} — előfizetés lemondva`,
            html: wrapEmail(`
              <h2 style="margin:0 0 12px;font-size:18px;color:#1e293b;">Kollektíva előfizetés lemondva</h2>
              <p style="color:#334155;font-size:14px;line-height:1.6;">
                <strong>${escapeHtml(ownerName)}</strong> lemondta a(z) <strong>${escapeHtml(col.name)}</strong> kollektíva előfizetését.
              </p>
              ${periodStr
                ? `<p style="color:#334155;font-size:14px;line-height:1.6;">A hozzáférés <strong>${periodStr}</strong>-ig aktív marad.</p>`
                : `<p style="color:#334155;font-size:14px;line-height:1.6;">Az előfizetés a számlázási időszak végén szűnik meg.</p>`
              }
              <p style="color:#64748b;font-size:13px;margin-top:16px;">Ha kérdésed van, vedd fel a kapcsolatot a kollektíva tulajdonosával.</p>
            `),
          }).catch(e => console.error('[subscriptions/cancel] member email failed:', memberEmail, e.message));
        }
      } catch (e) {
        console.error('[subscriptions/cancel] collective cascade error:', col.id, e.message);
      }
    }

    logAudit({
      entityId: null,
      userId: user.id,
      userName: user.email,
      action: isBasic ? 'Basic subscription cancelled' : 'Premium subscription cancelled',
      targetType: 'subscription',
      targetId: effectiveSubId,
      targetName: user.email,
      details: { period_end: periodEndIso, cascaded_collectives: canceledCollectives.length },
    });

    return NextResponse.json({
      ok: true,
      subscription_status: 'scheduled_cancel',
      subscription_period_end: periodEndIso,
      canceled_collectives: canceledCollectives,
    });
  }

  return NextResponse.json({
    ok: true,
    subscription_status: 'scheduled_cancel',
    subscription_period_end: periodEndIso,
  });
}
