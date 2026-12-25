import { NextResponse } from 'next/server';
import * as crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { wrapEmail } from '@/lib/emailTemplates';
import { logAudit } from '@/lib/audit';
import { grantPlan, endPlan } from '@/lib/billing';
import { retractPendingInvitations } from '@/lib/downgradeLock';
import { checkCollectiveBilling } from '@/lib/collectiveBilling';
import { familyForProduct, productIdOf, tierForFamily } from '@/lib/billingPlans';

const CREEM_BASE = process.env.CREEM_API_KEY?.startsWith('creem_test_')
  ? 'https://test-api.creem.io'
  : 'https://api.creem.io';

function verifySignature(payload, signature, secret) {
  const computed = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const expected = Buffer.from(computed);
  const received = Buffer.from(signature);
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

// ── Collective add-on sizes ──────────────────────────────────────────────────
// Product -> family mapping lives in lib/billingPlans.js.

const PRODUCT_TO_TIER = {
  [process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID]:  's',
  [process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_MEDIUM_PRODUCT_ID]: 'm',
  [process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_LARGE_PRODUCT_ID]:  'l',
};

// ── Subscription helpers ─────────────────────────────────────────────────────

/** Returns false when the grant failed, so that the caller can ask Creem to retry. */
async function grantPersonalPlan(admin, userId, subscriptionId, family, periodEnd = null) {
  let tier;
  try {
    tier = await grantPlan(admin, { userId, subscriptionId, family, periodEnd });
  } catch (err) {
    console.error('[creem webhook] grant error:', err.message);
    logAudit({ userId, action: 'Plan grant failed', targetType: 'subscription', targetId: subscriptionId, details: { error: err.message, family } });
    notifyAdmin({
      subject: '🚨 Előfizetés aktiválás sikertelen — OkosSzaki',
      bodyHtml: `
        <h2 style="margin:0 0 12px;font-size:18px;color:#991b1b;">Előfizetés aktiválás DB hiba</h2>
        <p style="color:#334155;font-size:14px;">A felhasználó fizetett, de az adatbázis frissítése sikertelen volt.</p>
        <table style="font-size:13px;color:#334155;width:100%;border-collapse:collapse;">
          <tr><td style="padding:4px 0;color:#64748b;">userId</td><td style="padding:4px 0;font-weight:700;">${userId}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">subscriptionId</td><td style="padding:4px 0;">${subscriptionId}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Csomag</td><td style="padding:4px 0;">${family}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Hiba</td><td style="padding:4px 0;color:#dc2626;">${escapeHtml(err.message)}</td></tr>
        </table>
        <p style="color:#334155;font-size:14px;margin-top:12px;"><strong>Teendő:</strong> ellenőrizd a profilt a superadmin felületen.</p>`,
    }).catch(() => {});
    return false;
  }
  console.log('[creem webhook] plan granted:', tier, 'userId:', userId);
  logAudit({ userId, action: tier === 'basic' ? 'Basic granted' : 'Premium granted', targetType: 'subscription', targetId: subscriptionId, details: { family } });
  if (tier !== 'premium') return true;

  // Ensure inclusive collective is active (create it if missing, reactivate if frozen)
  const { data: ownedMemberships } = await admin
    .from('collective_members')
    .select('collective_id')
    .eq('user_id', userId)
    .eq('role', 'owner')
    .eq('status', 'active');

  const ownedIds = (ownedMemberships || []).map(m => m.collective_id);
  if (ownedIds.length > 0) {
    const { data: inclusive } = await admin
      .from('collectives')
      .select('id, status, subscription_status')
      .in('id', ownedIds)
      .eq('is_inclusive', true)
      .maybeSingle();

    if (inclusive) {
      // BK-05: unfreeze inclusive collective on Premium grant
      if (inclusive.subscription_status !== 'active' || inclusive.status !== 'active') {
        await admin.from('collectives')
          .update({ subscription_status: 'active', status: 'active' })
          .eq('id', inclusive.id);
        logAudit({ userId, action: 'Inclusive collective unfrozen', targetType: 'collective', targetId: inclusive.id, details: { reason: 'premium_granted' } });
      }
      // Paid collectives remain frozen — owner must reactivate manually via Creem
    } else {
      // No inclusive collective yet — create one
      const profile = await getProfile(admin, userId);
      const displayName = profile?.display_name || 'Felhasználó';
      const newId = globalThis.crypto.randomUUID();
      await admin.from('collectives').insert({
        id:                  newId,
        name:                `${displayName} Csapata`,
        is_inclusive:        true,
        status:              'active',
        collective_tier:     'xs',
        subscription_status: 'active',
        owner_id:            userId,
      });
      await admin.from('collective_members').insert({
        collective_id: newId,
        user_id:       userId,
        role:          'owner',
        status:        'active',
      });
    }
  } else {
    // User owns no collectives yet — create inclusive one
    const profile = await getProfile(admin, userId);
    const displayName = profile?.display_name || 'Felhasználó';
    const newId = globalThis.crypto.randomUUID();
    await admin.from('collectives').insert({
      id:                  newId,
      name:                `${displayName} Csapata`,
      is_inclusive:        true,
      status:              'active',
      collective_tier:     'xs',
      subscription_status: 'active',
      owner_id:            userId,
    });
    await admin.from('collective_members').insert({
      collective_id: newId,
      user_id:       userId,
      role:          'owner',
      status:        'active',
    });
  }
  return true;
}

async function revokePersonalPlan(admin, userId, subscriptionId, family) {
  let result;
  try {
    result = await endPlan(admin, { userId, subscriptionId, family });
  } catch (err) {
    console.error('[creem webhook] revoke error:', err.message);
    logAudit({ userId, action: 'Plan revoke failed', targetType: 'subscription', targetId: subscriptionId, details: { error: err.message, family } });
    return false;
  }
  if (result === 'ignore') {
    await notifyAdmin({
      subject: '⚠️ Ismeretlen előfizetés szűnt meg — OkosSzaki',
      bodyHtml: `<p style="color:#334155;font-size:14px;">A(z) ${subscriptionId} előfizetés termékét nem sikerült azonosítani, ezért semmi nem változott (userId: ${userId}). Ellenőrizd a Creem termékazonosítókat.</p>`,
    });
  }
  // Paid collectives are only touched when the user falls all the way back to Free.
  if (result !== 'free') return true;

  // Fetch all collectives owned by this user
  const { data: ownedMemberships } = await admin
    .from('collective_members')
    .select('collective_id')
    .eq('user_id', userId)
    .eq('role', 'owner')
    .eq('status', 'active');

  const ownedIds = (ownedMemberships || []).map(m => m.collective_id);
  if (!ownedIds.length) return true;

  const { data: ownedCollectives } = await admin
    .from('collectives')
    .select('id, status, is_inclusive')
    .in('id', ownedIds)
    .is('deleted_at', null);

  const toDelete   = (ownedCollectives || []).filter(c => c.status === 'not_activated').map(c => c.id);
  const toFreeze   = (ownedCollectives || []).filter(c => c.status === 'active').map(c => c.id);

  // BK-04: hard-delete not_activated collectives (no data exists, cannot be activated without premium)
  if (toDelete.length > 0) {
    await admin.from('collectives').delete().in('id', toDelete);
    for (const id of toDelete) {
      logAudit({ userId, action: 'Collective auto-deleted (premium revoked)', targetType: 'collective', targetId: id, details: { reason: 'premium_revoked' } });
    }
  }

  // BK-05: freeze all active collectives (both inclusive and paid)
  if (toFreeze.length > 0) {
    await admin.from('collectives')
      .update({ subscription_status: 'canceled', status: 'frozen' })
      .in('id', toFreeze);
    // Auto-retract pending invitations
    await retractPendingInvitations(admin, toFreeze);
    for (const id of toFreeze) {
      logAudit({ userId, action: 'Collective frozen (premium revoked)', targetType: 'collective', targetId: id, details: { reason: 'premium_revoked' } });
    }
  }
  return true;
}

function parsePeriodEnd(raw) {
  if (!raw) return null;
  if (typeof raw === 'number') return new Date(raw * 1000).toISOString();
  if (typeof raw === 'string' && /^\d+$/.test(raw)) return new Date(Number(raw) * 1000).toISOString();
  return new Date(raw).toISOString(); // ISO string from Creem (e.g. currentPeriodEndDate)
}

async function updateCollectiveStatus(admin, subscriptionId, subscriptionStatus, periodEnd) {
  // Map Creem subscription_status → collective lifecycle status
  const lifecycleStatus = subscriptionStatus === 'active' ? 'active' : 'frozen';
  const update = { subscription_status: subscriptionStatus, status: lifecycleStatus };
  const iso = parsePeriodEnd(periodEnd);
  if (iso) update.subscription_period_end = iso;
  if (lifecycleStatus === 'active') {
    // On activation: also retract any stale invitations that were retracted on freeze
    // (members must be re-invited manually per PRICING.md §5)
  }
  const { error } = await admin.from('collectives').update(update).eq('creem_subscription_id', subscriptionId);
  if (error) console.error('[creem webhook] updateCollectiveStatus error:', error.message);
}

async function getProfile(admin, userId) {
  const { data } = await admin.from('profiles').select('display_name, email').eq('id', userId).single();
  return data;
}

async function notifyAdmin({ subject, bodyHtml }) {
  const to = process.env.ADMIN_EMAIL || process.env.SMTP_FROM_EMAIL;
  if (!to) return;
  await sendEmail({ to, subject, html: wrapEmail(bodyHtml) }).catch(err =>
    console.error('[webhook] email notification failed:', err.message)
  );
}

function escapeHtml(value) {
  return String(value ?? '—').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
}

// ── Handler ──────────────────────────────────────────────────────────────────

export async function POST(request) {
  const body = await request.text();
  const signature = request.headers.get('creem-signature');
  const webhookSecret = process.env.CREEM_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.error('[creem webhook] CREEM_WEBHOOK_SECRET is not configured — rejecting request');
    logAudit({ action: 'Webhook config error', targetType: 'payment', details: { error: 'CREEM_WEBHOOK_SECRET not configured' } });
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
  }
  if (!signature || !verifySignature(body, signature, webhookSecret)) {
    logAudit({ action: 'Webhook signature invalid', targetType: 'payment', details: { error: 'Invalid or missing creem-signature header', has_signature: !!signature } });
    // Alert admin — wrong secret means ALL future payments will silently fail
    notifyAdmin({
      subject: '🚨 Creem webhook signature hiba — OkosSzaki',
      bodyHtml: `
        <h2 style="margin:0 0 12px;font-size:18px;color:#991b1b;">Webhook aláírás érvénytelen</h2>
        <p style="color:#334155;font-size:14px;">A Creem webhook érkezett, de az aláírás nem egyezik a <code>CREEM_WEBHOOK_SECRET</code> értékével.</p>
        <p style="color:#334155;font-size:14px;"><strong>Következmény:</strong> minden beérkező fizetés feldolgozatlan marad, amíg a secret nem kerül javításra.</p>
        <p style="color:#334155;font-size:14px;">Ellenőrizd a Vercel env vars értékét és a Creem dashboard webhook signing secret értékét.</p>
        <p style="color:#64748b;font-size:12px;">Időpont: ${new Date().toLocaleString('hu-HU')}</p>`,
    }).catch(() => {});
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let event;
  try { event = JSON.parse(body); }
  catch {
    logAudit({ action: 'Webhook parse error', targetType: 'payment', details: { error: 'Invalid JSON body' } });
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { eventType, object: payload } = event;

  console.log('[creem webhook] eventType:', eventType);

  let userId =
    payload?.metadata?.userId ||
    payload?.checkout?.metadata?.userId ||
    payload?.metadata?.user_id ||
    payload?.checkout?.metadata?.user_id;

  const collectiveId =
    payload?.metadata?.collectiveId ||
    payload?.checkout?.metadata?.collectiveId ||
    null;

  const productId = productIdOf(payload);

  // checkout.completed wraps the real subscription inside payload.subscription.
  // All other events (subscription.active, .paid, .canceled) ARE the subscription object,
  // so payload.id is already the sub_... ID.
  const subscriptionId =
    payload?.subscription?.id ||
    payload?.id ||
    payload?.subscription_id;

  // Creem actual field names (from API inspection): current_period_end_date, next_transaction_date
  const periodEnd =
    payload?.current_period_end_date ||
    payload?.next_transaction_date   ||
    payload?.currentPeriodEndDate    ||
    payload?.nextTransactionDate     ||
    payload?.current_period_end      ||
    payload?.period_end              ||
    payload?.currentPeriodEnd        ||
    null;

  const creemCustomerId =
    payload?.customer?.id ||
    payload?.customer_id  ||
    payload?.customerId   ||
    payload?.checkout?.customer?.id ||
    null;

  const customerEmail =
    payload?.customer?.email ||
    payload?.checkout?.customer?.email ||
    null;

  const family = familyForProduct(productId);
  const isPersonal = !!tierForFamily(family);
  // Set when a plan change could not be written: answer 500 so that Creem retries.
  let failed = false;

  // Fallback: resolve userId from stored creem_customer_id or email when metadata is missing
  let resolvedViaFallback = false;
  if (!userId && creemCustomerId) {
    const { data: p } = await admin.from('profiles').select('id').eq('creem_customer_id', creemCustomerId).maybeSingle();
    if (p) { userId = p.id; resolvedViaFallback = true; console.log('[creem webhook] userId resolved via creem_customer_id'); }
  }
  if (!userId && customerEmail) {
    const { data: p } = await admin.from('profiles').select('id').eq('email', customerEmail).maybeSingle();
    if (p) { userId = p.id; resolvedViaFallback = true; console.log('[creem webhook] userId resolved via customer email'); }
  }

  // Persist creem_customer_id the first time we see it (only writes when column is NULL)
  if (userId && creemCustomerId) {
    await admin.from('profiles')
      .update({ creem_customer_id: creemCustomerId })
      .eq('id', userId)
      .is('creem_customer_id', null);
  }

  // If we resolved via fallback, backfill external_id on Creem so future webhooks carry metadata.userId
  if (resolvedViaFallback && userId && creemCustomerId) {
    fetch(`${CREEM_BASE}/v1/customers`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.CREEM_API_KEY },
      body: JSON.stringify({ customer_id: creemCustomerId, external_id: userId }),
    }).catch(err => console.error('[creem webhook] failed to backfill Creem external_id:', err.message));
  }

  console.log('[creem webhook] userId:', userId, '| productId:', productId, '| family:', family, '| subscriptionId:', subscriptionId);

  // Log every incoming webhook event with full context for support/troubleshooting
  logAudit({
    userId:     userId || null,
    action:     `Webhook received: ${eventType}`,
    targetType: 'payment',
    targetId:   subscriptionId || null,
    details: {
      event_type:      eventType,
      product_family:  family,
      product_id:      productId || null,
      subscription_id: subscriptionId || null,
      user_id:         userId || null,
      period_end:      periodEnd || null,
      has_userId:      !!userId,
    },
  });

  if (!userId && !['subscription.update', 'subscription.updated'].includes(eventType)) {
    logAudit({
      action:     'Webhook userId missing',
      targetType: 'payment',
      targetId:   subscriptionId || null,
      details: {
        event_type:      eventType,
        product_family:  family,
        subscription_id: subscriptionId || null,
        error:           'userId not found in payload metadata — cannot process event',
      },
    });
  }

  // These events write to the collective named in the metadata: check that the payer may.
  // Only the metadata userId counts here, not one guessed from the customer ID or email.
  if (family === 'addon' && collectiveId && ['checkout.completed', 'subscription.active', 'subscription.paid'].includes(eventType)) {
    const payerId = payload?.metadata?.userId || payload?.checkout?.metadata?.userId || null;
    const access = await checkCollectiveBilling(admin, { userId: payerId, collectiveId, subscriptionId });
    if (access === 'error') return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    if (access === 'denied') {
      logAudit({ userId: userId || null, action: 'Collective payment blocked — not owner', targetType: 'payment', targetId: subscriptionId, details: { event_type: eventType, collective_id: collectiveId, subscription_id: subscriptionId || null, product_id: productId || null, creem_status: payload?.status || null } });
      await notifyAdmin({
        subject: '🚨 Kollektíva fizetés elutasítva — OkosSzaki',
        bodyHtml: `<p style="color:#334155;font-size:14px;">A fizetés megtörtént, de a fizető nem a kollektíva tulajdonosa (vagy a kollektíva törölve lett), ezért semmi nem változott.</p>
          <p style="color:#334155;font-size:14px;">subscriptionId: ${escapeHtml(subscriptionId)}<br>userId: ${escapeHtml(payerId)}<br>collectiveId: ${escapeHtml(collectiveId)}</p>
          <p style="color:#334155;font-size:14px;"><strong>Teendő:</strong> mondd le és térítsd vissza az előfizetést a Creem felületén.</p>`,
      });
      return NextResponse.json({ received: true });
    }
  }

  switch (eventType) {

    case 'checkout.completed': {
      if (isPersonal && userId) {
        failed = !(await grantPersonalPlan(admin, userId, subscriptionId, family));
      } else if (isPersonal && !userId) {
        logAudit({ action: 'Checkout completed — plan not granted: userId missing', targetType: 'payment', targetId: subscriptionId, details: { event_type: eventType, product_id: productId } });
      }
      if (family === 'addon' && collectiveId && subscriptionId) {
        const tierCode = PRODUCT_TO_TIER[productId] || null;
        const updateData = { creem_subscription_id: subscriptionId, status: 'active' };
        if (tierCode) updateData.collective_tier = tierCode;
        const { error: colErr } = await admin.from('collectives')
          .update(updateData)
          .eq('id', collectiveId);
        if (colErr) {
          failed = true;
          logAudit({ userId: userId || null, action: 'Collective activation failed (checkout.completed)', targetType: 'collective', targetId: collectiveId, details: { error: colErr.message, subscription_id: subscriptionId, tier: tierCode } });
        } else {
          logAudit({ userId: userId || null, action: 'Collective activated', targetType: 'collective', targetId: collectiveId, details: { subscription_id: subscriptionId, tier: tierCode } });
        }
      }
      if (userId && !failed) {
        const profile = await getProfile(admin, userId);
        await notifyAdmin({
          subject: `🎉 Új előfizetés (${family}) — OkosSzaki`,
          bodyHtml: `
            <h2 style="margin:0 0 16px;font-size:18px;color:#1e293b;">Új előfizetés érkezett</h2>
            <table style="width:100%;border-collapse:collapse;font-size:14px;color:#334155;">
              <tr><td style="padding:6px 0;color:#64748b;width:140px;">Felhasználó</td><td style="padding:6px 0;font-weight:700;">${escapeHtml(profile?.display_name || '—')}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">E-mail</td><td style="padding:6px 0;">${escapeHtml(profile?.email || payload?.customer?.email)}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">Csomag</td><td style="padding:6px 0;">${family} · ${productId || '—'}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">Időpont</td><td style="padding:6px 0;">${new Date().toLocaleString('hu-HU')}</td></tr>
            </table>`,
        });
      }
      break;
    }

    case 'subscription.active':
    case 'subscription.paid': {
      if (isPersonal && userId) {
        const periodIso = parsePeriodEnd(periodEnd);
        failed = !(await grantPersonalPlan(admin, userId, subscriptionId, family, periodIso));
        if (!failed) {
          // Reactivation — clear any pending account deletion + grace period
          await admin.from('profiles').update({ scheduled_deletion_at: null, subscription_grace_until: null }).eq('id', userId);
          logAudit({ userId, action: `Subscription ${eventType}`, targetType: 'payment', targetId: subscriptionId, details: { family, period_end: periodIso, creem_status: payload?.status || null } });
        }
      } else if (isPersonal && !userId) {
        logAudit({ action: `Subscription ${eventType} — userId missing`, targetType: 'payment', targetId: subscriptionId, details: { family, error: 'Cannot grant plan: userId not in payload' } });
      }
      if ((family === 'addon') && subscriptionId) {
        // checkout.completed stored the checkout ID (ch_xxx) in creem_subscription_id;
        // subscription.active carries the real subscription ID (sub_xxx).
        // If collectiveId is in the metadata, update by collective.id so the correct
        // subscription ID is written and cancel/resume calls work against the right resource.
        if (collectiveId) {
          const addonPeriodIso = parsePeriodEnd(periodEnd);
          const addonUpdate = { creem_subscription_id: subscriptionId, status: 'active', subscription_status: 'active' };
          if (addonPeriodIso) addonUpdate.subscription_period_end = addonPeriodIso;
          const { error: addonErr } = await admin.from('collectives').update(addonUpdate).eq('id', collectiveId);
          if (addonErr) { failed = true; console.error('[creem webhook] addon activation by collectiveId error:', addonErr.message); }
          // Store in subscriptions table so cancel/resume can look up by collective_id
          if (userId) {
            const addonRow = { user_id: userId, creem_subscription_id: subscriptionId, product_family: 'addon', status: 'active', collective_id: collectiveId, updated_at: new Date().toISOString() };
            if (addonPeriodIso) addonRow.period_end = addonPeriodIso;
            const { error: rowErr } = await admin.from('subscriptions').upsert(addonRow, { onConflict: 'creem_subscription_id' });
            if (rowErr) { failed = true; console.error('[creem webhook] addon subscription row error:', rowErr.message); }
          }
        } else {
          await updateCollectiveStatus(admin, subscriptionId, 'active', periodEnd);
        }
        logAudit({ userId: userId || null, action: failed ? 'Addon subscription activation failed' : 'Addon subscription activated', targetType: 'payment', targetId: subscriptionId, details: { family, collective_id: collectiveId || null, period_end: periodEnd || null } });
      }
      break;
    }

    case 'subscription.canceled': {
      if (family === 'addon') {
        if (subscriptionId) {
          await updateCollectiveStatus(admin, subscriptionId, 'canceled', periodEnd);
          // Auto-retract pending invitations on freeze (BK-05)
          const { data: frozenCollective } = await admin
            .from('collectives').select('id').eq('creem_subscription_id', subscriptionId).maybeSingle();
          if (frozenCollective?.id) {
            await retractPendingInvitations(admin, [frozenCollective.id]);
            logAudit({ userId: userId || null, action: 'Collective invitations retracted (addon canceled)', targetType: 'collective', targetId: frozenCollective.id, details: { subscription_id: subscriptionId } });
          }
          logAudit({ userId: userId || null, action: 'Addon subscription canceled', targetType: 'payment', targetId: subscriptionId, details: { family } });
        }
      } else {
        if (userId) failed = !(await revokePersonalPlan(admin, userId, subscriptionId, family));
        else logAudit({ action: 'Subscription canceled — userId missing', targetType: 'payment', targetId: subscriptionId, details: { error: 'Cannot revoke plan: userId not in payload' } });
      }
      if (userId) {
        const profile = await getProfile(admin, userId);
        await notifyAdmin({
          subject: `⚠️ Lemondott előfizetés (${family}) — OkosSzaki`,
          bodyHtml: `
            <h2 style="margin:0 0 16px;font-size:18px;color:#1e293b;">Előfizetés lemondva</h2>
            <table style="width:100%;border-collapse:collapse;font-size:14px;color:#334155;">
              <tr><td style="padding:6px 0;color:#64748b;width:140px;">Felhasználó</td><td style="padding:6px 0;font-weight:700;">${escapeHtml(profile?.display_name || '—')}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">E-mail</td><td style="padding:6px 0;">${escapeHtml(profile?.email || payload?.customer?.email)}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">Csomag</td><td style="padding:6px 0;">${family} · ${productId || '—'}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">Időpont</td><td style="padding:6px 0;">${new Date().toLocaleString('hu-HU')}</td></tr>
            </table>`,
        });
      }
      break;
    }

    case 'subscription.expired':
    case 'subscription.paused': {
      const newStatus = eventType === 'subscription.paused' ? 'paused' : 'expired';
      if (family === 'addon') {
        if (subscriptionId) {
          await updateCollectiveStatus(admin, subscriptionId, newStatus, periodEnd);
          logAudit({ userId: userId || null, action: `Addon subscription ${newStatus}`, targetType: 'payment', targetId: subscriptionId, details: { family } });
        }
      } else {
        if (userId) {
          failed = !(await revokePersonalPlan(admin, userId, subscriptionId, family));
          logAudit({ userId, action: `Personal subscription ${newStatus}`, targetType: 'payment', targetId: subscriptionId, details: { family } });
        } else {
          logAudit({ action: `Subscription ${newStatus} — userId missing`, targetType: 'payment', targetId: subscriptionId, details: { error: 'Cannot revoke plan: userId not in payload' } });
        }
      }
      break;
    }

    // Creem sends 'subscription.update' (a change without a status change, e.g. another product).
    case 'subscription.update':
    case 'subscription.updated': {
      if (isPersonal && userId && ['active', 'trialing'].includes(payload?.status)) {
        failed = !(await grantPersonalPlan(admin, userId, subscriptionId, family, parsePeriodEnd(periodEnd)));
      } else if (family === 'addon' && productId && subscriptionId) {
        const tierCode = PRODUCT_TO_TIER[productId] || null;
        if (tierCode) {
          await admin.from('collectives')
            .update({ collective_tier: tierCode })
            .eq('creem_subscription_id', subscriptionId);
          logAudit({ userId: userId || null, action: 'Collective tier updated', targetType: 'collective', targetId: subscriptionId, details: { tier: tierCode, subscription_id: subscriptionId } });
        }
      } else {
        logAudit({ userId: userId || null, action: 'Subscription updated (no DB action)', targetType: 'payment', targetId: subscriptionId, details: { family } });
      }
      break;
    }

    case 'subscription.payment_failed': {
      if (isPersonal && userId) {
        const { data: config } = await admin.from('pricing_config')
          .select('value').eq('key', 'payment_grace_days').single();
        const graceDays = Number(config?.value ?? 5);
        const graceUntil = new Date(Date.now() + graceDays * 24 * 60 * 60 * 1000).toISOString();
        await admin.from('profiles')
          .update({ subscription_grace_until: graceUntil })
          .eq('id', userId);
        logAudit({ userId, action: 'Payment failed — grace period started', targetType: 'payment', targetId: subscriptionId, details: { grace_until: graceUntil, grace_days: graceDays } });
      } else if (family === 'addon' && subscriptionId) {
        const { data: config } = await admin.from('pricing_config')
          .select('value').eq('key', 'payment_grace_days').single();
        const graceDays = Number(config?.value ?? 5);
        const graceUntil = new Date(Date.now() + graceDays * 24 * 60 * 60 * 1000).toISOString();
        await admin.from('collectives')
          .update({ subscription_grace_until: graceUntil })
          .eq('creem_subscription_id', subscriptionId);
        logAudit({ userId: userId || null, action: 'Addon payment failed — grace period started', targetType: 'payment', targetId: subscriptionId, details: { grace_until: graceUntil } });
      }
      break;
    }

    default:
      logAudit({ userId: userId || null, action: `Webhook unhandled event: ${eventType}`, targetType: 'payment', targetId: subscriptionId, details: { event_type: eventType, family } });
      break;
  }

  if (failed) return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  return NextResponse.json({ received: true });
}
