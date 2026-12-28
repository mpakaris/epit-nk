import { describe, it, expect, vi } from 'vitest';
import { getEmailContent } from '@/lib/emailTemplates';

const added = [];
const inv = { id: 'i1', email: 'new@x.hu', status: 'pending', collective_id: 'c1', invited_by: 'o1' };
const chain = table => {
  const q = {
    select: () => q, eq: () => q, update: () => q,
    single: async () => ({ data: table === 'collective_invitations' ? inv : null, error: null }),
    upsert: async row => { added.push(row); return { error: null }; },
    then: ok => ok({ data: null, error: null }),
  };
  return q;
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: chain, auth: { admin: { createUser: async () => ({ data: { user: { id: 'u9' } }, error: null }) } } }) }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/email', () => ({ sendEmail: async () => {} }));
vi.mock('@/lib/audit', () => ({ logAudit: async () => {} }));
const { POST } = await import('@/app/api/invitations/[token]/register/route');

describe('an invitation', () => {
  it('lets a new person register and join as contributor', async () => {
    const req = new Request('http://x', { method: 'POST', body: JSON.stringify({ name: 'A', password: 'Abcdefg1' }) });
    const res = await POST(req, { params: Promise.resolve({ token: 't' }) });
    expect(res.status).toBe(200);
    expect(added).toEqual([expect.objectContaining({ user_id: 'u9', role: 'contributor', status: 'active' })]);
  });
  it('is mailed with a Hungarian subject', () => {
    const mail = getEmailContent('collective_invitation', 'hu', { inviter_name: 'A', collective_name: 'B' });
    expect(mail.subject).toBe('A meghívott a(z) B kollektívába');
  });
});

describe('the expired-trial wording', () => {
  it('never promises a free Basic plan: a trial drops to Free', async () => {
    const { readFileSync } = await import('node:fs');
    for (const file of ['src/lib/emailTemplatesI18n.js', 'src/components/WelcomeModal.jsx']) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/(free|ingyenes|kostenlosen) Basic/i);
    }
  });
});
