// Pure tests for the pricing gate rules. No database, no network.
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => { throw new Error('no DB in unit tests'); } }));

const { checkGate, documentCreateBlock } = await import('@/lib/checkGate');
const { canUnlockToPersonal } = await import('@/lib/transferLock');
const { readOnlyResponse } = await import('@/lib/readOnlyGuard');

const free    = { role: 'user', subscription_tier: 'free' };
const expired = { role: 'user', subscription_tier: 'free', trial_ends_at: '2000-01-01' };
const basic   = { role: 'user', subscription_tier: 'basic' };
const premium = { role: 'user', subscription_tier: 'premium' };
const trial   = { role: 'user', subscription_tier: 'free', trial_ends_at: '2999-01-01' };
const sa      = { role: 'superadmin' };

describe('document creation', () => {
  it('blocks Free, expired trial and a missing profile', () => {
    for (const p of [free, expired, null, {}]) expect(checkGate(p, 'document_create').allowed).toBe(false);
  });

  it('lets Basic create personal documents but not collective ones', async () => {
    expect(documentCreateBlock(basic, 'quote', false)).toBeNull();
    const res = documentCreateBlock(basic, 'quote', true);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'LIMIT_REACHED', docType: 'quote', upgrade_required: 'premium' });
  });

  it('lets Premium, active Trial and superadmin create anywhere', () => {
    for (const p of [premium, trial, sa]) expect(documentCreateBlock(p, 'survey', true)).toBeNull();
  });
});

describe('unlock and read-only', () => {
  it('Free may unlock only seed documents', () => {
    expect(canUnlockToPersonal(free, { is_seed: false }).allowed).toBe(false);
    expect(canUnlockToPersonal(free, { is_seed: true }).allowed).toBe(true);
    expect(canUnlockToPersonal(basic, { is_seed: false }).allowed).toBe(true);
  });

  it('read-only documents return 403 except for superadmin', () => {
    expect(readOnlyResponse({ is_read_only: true }, 'user').status).toBe(403);
    expect(readOnlyResponse({ is_read_only: true }, 'superadmin')).toBeNull();
    expect(readOnlyResponse({ is_read_only: false }, 'user')).toBeNull();
  });
});
