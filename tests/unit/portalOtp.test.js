import { describe, it, expect, beforeEach } from 'vitest';
import { issueCode, redeemCode, portalEmail, MAX_ATTEMPTS, MAX_CODES } from '@/lib/portalOtp';
import { getClientIp } from '@/lib/rateLimit';

// A portal_otps table in memory, with just the filters the helper uses.
let rows; let down;
function query() {
  const tests = []; let values = null; let mode = 'select'; let head = false;
  const run = () => {
    if (down) return { data: null, count: null, error: { message: 'down' } };
    if (mode === 'insert') { rows.push({ id: rows.length + 1, used_at: null, created_at: new Date().toISOString(), ...values }); return { error: null }; }
    const hit = rows.filter(r => tests.every(t => t(r)));
    if (mode === 'delete') rows = rows.filter(r => !hit.includes(r));
    if (mode === 'update') hit.forEach(r => Object.assign(r, values));
    return { data: head ? null : hit, count: hit.length, error: null };
  };
  const add = t => { tests.push(t); return q; };
  const q = {
    select: (_, o) => { head = !!o?.head; return q; },
    insert: v => { mode = 'insert'; values = v; return q; },
    update: v => { mode = 'update'; values = v; return q; },
    delete: () => { mode = 'delete'; return q; },
    eq: (k, v) => add(r => r[k] === v), neq: (k, v) => add(r => r[k] !== v),
    gt: (k, v) => add(r => r[k] > v), lt: (k, v) => add(r => r[k] < v), is: (k, v) => add(r => r[k] === v),
    then: (ok, bad) => Promise.resolve(run()).then(ok, bad),
  };
  return q;
}
const admin = { from: query };
beforeEach(() => { rows = []; down = false; });

describe('portal login codes', () => {
  it('logs in once with the sent code', async () => {
    const code = await issueCode(admin, 'a@b.hu');
    expect(await redeemCode(admin, 'a@b.hu', code)).toBe('ok');
    expect(await redeemCode(admin, 'a@b.hu', code)).toBe('wrong');
  });
  it('locks the address after too many guesses, even for the right code', async () => {
    const code = await issueCode(admin, 'a@b.hu');
    const wrong = code === '111111' ? '222222' : '111111';
    for (let i = 0; i < MAX_ATTEMPTS; i++) expect(await redeemCode(admin, 'a@b.hu', wrong)).toBe('wrong');
    expect(await redeemCode(admin, 'a@b.hu', code)).toBe('locked');
    const next = await issueCode(admin, 'a@b.hu');
    expect(await redeemCode(admin, 'a@b.hu', next)).toBe('locked');
  });
  it('limits how many codes one address can ask for', async () => {
    for (let i = 0; i < MAX_CODES; i++) expect(await issueCode(admin, 'a@b.hu')).toMatch(/^\d{6}$/);
    expect(await issueCode(admin, 'a@b.hu')).toBeNull();
  });
  it('refuses when the database fails', async () => {
    down = true;
    await expect(redeemCode(admin, 'a@b.hu', '123456')).rejects.toThrow('down');
    await expect(issueCode(admin, 'a@b.hu')).rejects.toThrow('down');
  });
  it('accepts one plain address only', () => {
    expect(portalEmail(' A@B.hu ')).toBe('a@b.hu');
    for (const bad of ['Név <a@b.hu>', 'a@b.hu, c@d.hu', 'ab.hu', 7, undefined]) expect(portalEmail(bad)).toBeNull();
  });
  it('ignores an IP header the visitor can set', () => {
    const headers = new Headers({ 'cf-connecting-ip': '1.1.1.1', 'x-real-ip': '9.9.9.9' });
    expect(getClientIp({ headers })).toBe('9.9.9.9');
  });
});
