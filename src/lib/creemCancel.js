const CREEM_BASE = process.env.CREEM_API_KEY?.startsWith('creem_test_')
  ? 'https://test-api.creem.io'
  : 'https://api.creem.io';

const LIVE = ['active', 'trialing', 'scheduled_cancel', 'paused', 'past_due', 'unpaid'];

export class CreemCancelError extends Error {
  constructor(failed) {
    super(`The paid subscription could not be canceled (${failed.join(', ')}). Cancel it in Creem, then try again.`);
    this.name = 'CreemCancelError';
  }
}

/** Ends one subscription at once. True when nothing is being charged any more. */
async function cancelOne(id) {
  try {
    const res = await fetch(`${CREEM_BASE}/v1/subscriptions/${id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.CREEM_API_KEY },
    });
    if (res.ok || res.status === 404) return true;
    const body = await res.json().catch(() => ({}));
    const message = [body.message].flat().join(' ').toLowerCase();
    return message.includes('already canceled') || message.includes('does not exist') || message.includes('not found');
  } catch {
    return false;
  }
}

/**
 * A checkout stores its own id (ch_) until the subscription id (sub_) arrives, so a
 * checkout id is only a failure when there is no subscription id next to it.
 */
async function cancelScope(ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  const subs = unique.filter(id => !id.startsWith('ch_'));
  if (!subs.length) return unique;
  const failed = [];
  for (const id of subs) if (!(await cancelOne(id))) failed.push(id);
  return failed;
}

const markCanceled = (admin, ids) => admin.from('subscriptions')
  .update({ status: 'canceled', updated_at: new Date().toISOString() }).in('creem_subscription_id', ids);

async function read(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data || [];
}

/**
 * Cancels what an account pays for, before it is deleted or re-planned. Throws if anything
 * may still be charged, so the caller must not go on. `families` limits it to the user's own
 * plans; without it the teams they own are canceled too.
 */
export async function cancelPaidSubscriptions(admin, userId, { families } = {}) {
  let own = admin.from('subscriptions').select('creem_subscription_id').eq('user_id', userId)
    .in('status', LIVE).not('creem_subscription_id', 'is', null);
  if (families) own = own.in('product_family', families);
  const scopes = [(await read(own)).map(r => r.creem_subscription_id)];

  if (!families) {
    const owned = await read(admin.from('collective_members').select('collective_id').eq('user_id', userId).eq('role', 'owner'));
    for (const { collective_id } of owned) {
      const team = await read(admin.from('collectives').select('creem_subscription_id, subscription_status').eq('id', collective_id));
      const rows = await read(admin.from('subscriptions').select('creem_subscription_id').eq('collective_id', collective_id).in('status', LIVE));
      const paid = team.filter(t => LIVE.includes(t.subscription_status));
      scopes.push([...paid, ...rows].map(r => r.creem_subscription_id));
    }
  }

  const failed = [];
  for (const ids of scopes) {
    const bad = await cancelScope(ids);
    failed.push(...bad);
    const done = ids.filter(id => id && !bad.length);
    if (done.length) await markCanceled(admin, done);
  }
  if (failed.length) throw new CreemCancelError(failed);
}
