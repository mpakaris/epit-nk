import { sendEmail } from '@/lib/email';
import { wrapEmail } from '@/lib/emailTemplates';
import { escapeHtml } from '@/lib/escapeHtml';
import { logAudit } from '@/lib/audit';
import { alertOwner } from '@/lib/alertOwner';

/**
 * Calculate the next billing date from the subscription start date.
 * Billing day = same day-of-month as the start date, every month.
 * If that day has already passed this month, the next billing is next month.
 */
export function calcNextBillingDate(subscriptionStartIso) {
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

const isoDate = sub => {
  const raw = sub?.current_period_end_date ?? sub?.next_transaction_date ?? sub?.currentPeriodEnd ?? sub?.current_period_end ?? sub?.periodEnd ?? sub?.period_end ?? null;
  return raw ? new Date(typeof raw === 'number' ? raw * 1000 : raw).toISOString() : null;
};

/** A team may still hold the checkout ID (ch_); billing needs the subscription ID. */
async function subscriptionId(admin, team) {
  if (!team.creem_subscription_id.startsWith('ch_')) return team.creem_subscription_id;
  const { data } = await admin.from('subscriptions')
    .select('creem_subscription_id')
    .eq('collective_id', team.id)
    .eq('product_family', 'addon')
    .like('creem_subscription_id', 'sub_%')
    .in('status', ['active', 'trialing', 'scheduled_cancel'])
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const id = data?.creem_subscription_id;
  if (id) await admin.from('collectives').update({ creem_subscription_id: id }).eq('id', team.id);
  return id || null;
}

/** @returns {{ state: 'cancelled'|'ended'|'failed', periodEnd?: string|null, creemStatus?: number, error?: string }} */
async function cancelAtCreem(creemBase, id) {
  const headers = { 'Content-Type': 'application/json', 'x-api-key': process.env.CREEM_API_KEY };
  let res = null;
  let error;
  try {
    res = await fetch(`${creemBase}/v1/subscriptions/${id}/cancel`, { method: 'POST', headers, body: JSON.stringify({ mode: 'scheduled' }) });
    if (res.ok) return { state: 'cancelled', periodEnd: isoDate(await res.json().catch(() => ({}))) };
  } catch (e) {
    error = e.message;
  }
  // Refused or unanswered: the error text cannot be trusted, so ask what the status really is.
  try {
    const check = await fetch(`${creemBase}/v1/subscriptions?subscription_id=${encodeURIComponent(id)}`, { headers });
    const sub = check.ok ? await check.json() : null;
    if (sub?.status === 'scheduled_cancel') return { state: 'cancelled', periodEnd: isoDate(sub) };
    if (sub?.status === 'canceled' || sub?.status === 'expired') return { state: 'ended' };
  } catch (e) {
    error = error || e.message;
  }
  return { state: 'failed', creemStatus: res?.status, error };
}

async function mailMembers(admin, team, ownerName, periodEnd) {
  const { data: members } = await admin.from('collective_members')
    .select('profiles!collective_members_user_id_fkey(email, locale)')
    .eq('collective_id', team.id)
    .eq('status', 'active')
    .neq('role', 'owner');
  const until = periodEnd ? new Date(periodEnd).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' }) : null;
  const p = text => `<p style="color:#334155;font-size:14px;line-height:1.6;">${text}</p>`;
  for (const member of members || []) {
    const to = member.profiles?.email;
    if (!to) continue;
    sendEmail({
      to,
      subject: `${team.name} — előfizetés lemondva`,
      html: wrapEmail(`
        <h2 style="margin:0 0 12px;font-size:18px;color:#1e293b;">Kollektíva előfizetés lemondva</h2>
        ${p(`<strong>${escapeHtml(ownerName)}</strong> lemondta a(z) <strong>${escapeHtml(team.name)}</strong> kollektíva előfizetését.`)}
        ${p(until ? `A hozzáférés <strong>${until}</strong>-ig aktív marad.` : 'Az előfizetés a számlázási időszak végén szűnik meg.')}
        <p style="color:#64748b;font-size:13px;margin-top:16px;">Ha kérdésed van, vedd fel a kapcsolatot a kollektíva tulajdonosával.</p>
      `),
    }).catch(e => console.error('[cancelTeams] member email failed:', e.message));
  }
}

/** The paid teams this user owns. Throws when they cannot be read. */
async function paidTeams(admin, userId) {
  const { data: memberships, error } = await admin.from('collective_members')
    .select('collective_id')
    .eq('user_id', userId)
    .eq('role', 'owner')
    .eq('status', 'active');
  if (error) throw new Error(error.message);
  const ids = (memberships || []).map(m => m.collective_id);
  if (!ids.length) return [];
  const { data, error: teamError } = await admin.from('collectives')
    .select('id, name, creem_subscription_id, created_at')
    .in('id', ids)
    .in('subscription_status', ['active', 'trialing'])
    .not('creem_subscription_id', 'is', null);
  if (teamError) throw new Error(teamError.message);
  return data || [];
}

/**
 * Cancels the user's paid teams at the end of their period. A team counts as cancelled only
 * when Creem says so; otherwise it is left as it is, audited, and named in `failed`.
 * @returns {Promise<{ canceled: object[], failed: {name: string}[], unchecked: boolean }>}
 */
export async function cancelTeams(admin, { user, cascade, creemBase }) {
  const result = { canceled: [], failed: [], unchecked: false };
  if (!cascade) return result;

  const audit = (action, team, details) => logAudit({
    entityId: team?.id || null, userId: user.id, userName: user.email, action,
    targetType: 'collective', targetId: team?.id || user.id, targetName: team?.name, details,
  });

  let teams;
  try {
    teams = await paidTeams(admin, user.id);
  } catch (e) {
    audit('Collective subscriptions could not be checked', null, { error: e.message });
    await alertOwner('Team subscription not cancelled with the personal plan (see audit log)');
    return { ...result, unchecked: true };
  }
  if (!teams.length) return result;

  const { data: owner } = await admin.from('profiles').select('display_name').eq('id', user.id).single();
  let alert = false;

  for (const team of teams) {
    let outcome;
    try {
      const id = await subscriptionId(admin, team);
      outcome = id ? await cancelAtCreem(creemBase, id) : { state: 'failed', error: 'no subscription ID' };
      outcome.id = id || team.creem_subscription_id;
    } catch (e) {
      outcome = { state: 'failed', error: e.message, id: team.creem_subscription_id };
    }

    if (outcome.state === 'ended') {
      audit('Collective subscription already ended in Creem', team, { subscription_id: outcome.id });
      continue;
    }
    if (outcome.state === 'failed') {
      result.failed.push({ name: team.name });
      alert = true;
      audit('Collective subscription cancel failed', team, { subscription_id: outcome.id, creem_status: outcome.creemStatus, error: outcome.error });
      continue;
    }

    const periodEnd = outcome.periodEnd || (team.created_at ? calcNextBillingDate(team.created_at).toISOString() : null);
    const update = { subscription_status: 'scheduled_cancel' };
    if (periodEnd) update.subscription_period_end = periodEnd;
    const { error } = await admin.from('collectives').update(update).eq('id', team.id);
    if (error) {
      alert = true;
      audit('Collective cancel not saved', team, { subscription_id: outcome.id, error: error.message });
    }
    result.canceled.push({ name: team.name, period_end: periodEnd });
    await mailMembers(admin, team, owner?.display_name || 'A tulajdonos', periodEnd);
  }

  if (alert) await alertOwner('Team subscription not cancelled with the personal plan (see audit log)');
  return result;
}
