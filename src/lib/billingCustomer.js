// Which Creem customer's billing portal a user may open. A portal shows invoices and cancels
// plans, so anything that does not clearly belong to the caller is refused.
import { LIVE_STATUSES, PERSONAL_FAMILIES } from '@/lib/billingPlans';
import { creemBase, fetchSubscription } from '@/lib/personalSubscription';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const same = (a, b) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

async function rows(query) {
  const { data, error } = await query;
  if (error) throw new Error(`billing lookup failed: ${error.message}`);
  return data || [];
}

async function fromSubscription(admin, userId) {
  const subs = await rows(admin.from('subscriptions')
    .select('creem_subscription_id')
    .eq('user_id', userId)
    .in('product_family', PERSONAL_FAMILIES)
    .in('status', LIVE_STATUSES)
    .order('created_at', { ascending: false }));

  for (const { creem_subscription_id: id } of subs) {
    if (!id?.startsWith('sub_')) continue; // `ch_` is a checkout ID
    const sub = await fetchSubscription(id);
    const owner = sub?.metadata?.userId;
    if (!sub || (owner && owner !== userId)) continue;
    const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? sub.customer_id;
    if (customerId) return customerId;
  }
  return null;
}

/** True when another account that still exists is tied to this customer. */
async function heldByAnotherAccount(admin, userId, customer) {
  const named = [customer.metadata?.userId, customer.external_id]
    .filter(id => UUID.test(id || '') && id !== userId);
  const holders = await rows(admin.from('profiles').select('id, deleted_at').eq('creem_customer_id', customer.id));
  for (const id of named) holders.push(...await rows(admin.from('profiles').select('id, deleted_at').eq('id', id)));
  return holders.some(p => p.id !== userId && !p.deleted_at);
}

// Only the signed-in, confirmed address counts, never profiles.email
async function fromEmail(admin, user) {
  if (!user.email_confirmed_at) return { refused: 'email not confirmed' };
  const res = await fetch(`${creemBase()}/v1/customers?email=${encodeURIComponent(user.email)}`, {
    headers: { 'x-api-key': process.env.CREEM_API_KEY },
  });
  if (res.status === 404) return { refused: 'no customer' };
  if (!res.ok) throw new Error(`Creem customer lookup failed: ${res.status}`);

  const customer = await res.json();
  if (customer?.object !== 'customer' || !customer.id || !same(customer.email, user.email)) return { refused: 'no customer' };
  if (await heldByAnotherAccount(admin, user.id, customer)) return { refused: 'customer belongs to another account' };
  return { customerId: customer.id };
}

/**
 * @returns {Promise<{ customerId: string, remember?: boolean } | { refused: string }>}
 * Throws when Creem or the database cannot be asked. `remember` marks an ID safe to store:
 * a stored ID is trusted by history, status and the webhook, so an email match is not enough.
 */
export async function billingCustomer(admin, user) {
  const [profile] = await rows(admin.from('profiles').select('creem_customer_id').eq('id', user.id));
  if (profile?.creem_customer_id) return { customerId: profile.creem_customer_id };

  const customerId = await fromSubscription(admin, user.id);
  if (customerId) return { customerId, remember: true };

  return fromEmail(admin, user);
}
