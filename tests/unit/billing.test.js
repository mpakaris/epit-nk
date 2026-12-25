// Pure tests for product -> plan mapping, activation checks and revoke decisions.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import {
  familyForProduct, productIdOf, tierFromRows, tierAfterGrant, revokeDecision, verifyActivation, verifyAddonActivation } from '@/lib/billingPlans';

beforeAll(() => {
  vi.stubEnv('NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID', 'prod_premium');
  vi.stubEnv('NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID', 'prod_basic');
  vi.stubEnv('NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID', 'prod_s');
  vi.stubEnv('NEXT_PUBLIC_CREEM_COLLECTIVE_MEDIUM_PRODUCT_ID', '');
  vi.stubEnv('NEXT_PUBLIC_CREEM_COLLECTIVE_LARGE_PRODUCT_ID', '');
});
afterAll(() => vi.unstubAllEnvs());

const row = (id, family, status = 'active', period_end = null) =>
  ({ creem_subscription_id: id, product_family: family, status, period_end });

describe('product to plan', () => {
  it('maps the configured products and nothing else', () => {
    expect(familyForProduct('prod_premium')).toBe('premium');
    expect(familyForProduct('prod_basic')).toBe('basic');
    expect(familyForProduct('prod_s')).toBe('addon');
    for (const id of ['prod_other', '', null, undefined]) expect(familyForProduct(id)).toBe('unknown');
  });

  it('reads the product from object and string payloads', () => {
    expect(productIdOf({ product: { id: 'a' } })).toBe('a');
    expect(productIdOf({ product: 'b' })).toBe('b');
    expect(productIdOf({ checkout: { product_id: 'c' } })).toBe('c');
    expect(productIdOf(null)).toBeNull();
  });
});

describe('activation', () => {
  const sub = {
    id: 'sub_1', status: 'active', product: { id: 'prod_basic' },
    customer: { id: 'cust_1', email: 'A@x.hu' }, metadata: { userId: 'u1' },
  };
  const verify = (subscription, extra = {}) =>
    verifyActivation({ subscription, userId: 'u1', userEmail: 'a@x.hu', ...extra });

  it('grants the plan of the purchased product', () => {
    expect(verify(sub)).toEqual({ ok: true, family: 'basic', customerId: 'cust_1' });
    expect(verify({ ...sub, metadata: null }).ok).toBe(true); // matched by e-mail
  });

  it('fails closed', () => {
    expect(verify(null).status).toBe(503);
    expect(verify({ ...sub, metadata: null, customer: 'cust_1' }).status).toBe(503);
    expect(verify({ ...sub, metadata: { userId: 'u2' } }).status).toBe(403);
    expect(verify(sub, { checkout: { metadata: { userId: 'u2' } } }).status).toBe(403);
    expect(verify({ ...sub, metadata: null, customer: { email: 'b@x.hu' } }).status).toBe(403);
    expect(verify({ ...sub, status: 'canceled' }).status).toBe(402);
    expect(verify({ ...sub, product: 'prod_s' }).status).toBe(409);
    expect(verify({ ...sub, product: 'prod_other' }).status).toBe(409);
  });
});

describe('grant', () => {
  it('writes Basic for a Basic payment, also when a legacy row says premium', () => {
    expect(tierAfterGrant({ family: 'basic', subscriptionId: 'sub_1', currentTier: 'premium', rows: [row('sub_1', 'premium')] })).toBe('basic');
  });

  it('keeps Premium while another Premium subscription is live', () => {
    expect(tierAfterGrant({ family: 'basic', subscriptionId: 'sub_2', currentTier: 'premium', rows: [row(null, 'premium')] })).toBe('premium');
  });

  it('never gives Premium back from a stale row', () => {
    expect(tierAfterGrant({ family: 'basic', subscriptionId: 'sub_2', currentTier: 'free', rows: [row('sub_1', 'premium')] })).toBe('basic');
  });

  it('grants nothing for add-ons and unknown products', () => {
    for (const family of ['addon', 'unknown']) expect(tierAfterGrant({ family, rows: [] })).toBeNull();
  });
});

describe('revoke', () => {
  const decide = (family, rows, subscriptionId = 'sub_1') => revokeDecision({ family, subscriptionId, rows }).action;

  it('falls to Free when nothing else is live', () => {
    expect(decide('premium', [row('sub_1', 'premium'), row('sub_0', 'premium', 'canceled')])).toBe('free');
  });

  it('keeps Premium or falls to Basic when another subscription is live', () => {
    expect(decide('premium', [row('sub_1', 'premium'), row('sub_2', 'premium')])).toBe('keep');
    expect(decide('premium', [row('sub_1', 'premium'), row('sub_2', 'basic')])).toBe('basic');
    expect(decide('basic', [row('sub_1', 'basic'), row(null, 'premium')])).toBe('keep');
  });

  it('ignores checkout placeholders and lapsed cancellations', () => {
    expect(decide('premium', [row('ch_1', 'premium')])).toBe('free');
    expect(decide('basic', [row('ch_1', 'premium')])).toBe('keep');
    expect(tierFromRows([row('sub_2', 'premium', 'scheduled_cancel', '2000-01-01')])).toBe('free');
    expect(tierFromRows([row('sub_2', 'premium', 'scheduled_cancel', '2999-01-01')])).toBe('premium');
  });

  it('changes nothing when it cannot tell what ended', () => {
    expect(decide('unknown', [row('sub_9', 'premium')])).toBe('ignore');
    expect(decide('premium', [], null)).toBe('ignore');
    expect(decide('unknown', [row('sub_1', 'premium')])).toBe('free'); // known from its row
  });
});

describe('collective add-on activation', () => {
  const sub = (over) => ({ id: 'sub_a', status: 'active', product: 'prod_s', metadata: { userId: 'u1' }, ...over });
  const run = (s) => {
    process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID = 'prod_s';
    return verifyAddonActivation({ subscription: s, userId: 'u1', userEmail: 'a@b.hu' });
  };
  it('accepts only the caller\'s live add-on subscription', () => {
    expect(run(sub())).toEqual({ ok: true, productId: 'prod_s' });
    expect(run(null).status).toBe(503);
    expect(run(sub({ metadata: { userId: 'other' } })).status).toBe(403);
    expect(run(sub({ status: 'canceled' })).status).toBe(402);
    expect(run(sub({ product: 'prod_other' })).status).toBe(409);
  });
});
