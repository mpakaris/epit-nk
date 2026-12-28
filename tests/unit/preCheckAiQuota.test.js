import { describe, it, expect, vi, beforeEach } from 'vitest';

const { block, generate, saved } = vi.hoisted(() => ({ block: vi.fn(), generate: vi.fn(), saved: [] }));
vi.mock('@/lib/aiGate', () => ({ aiPromptBlock: block }));
vi.mock('@/lib/preCheckAi', () => ({ generatePreCheckQuestions: generate }));
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }));
vi.mock('@/lib/checkGate', () => ({ checkGate: () => ({ allowed: true }) }));
vi.mock('@/lib/collectiveGuard', () => ({ checkCollectiveStatus: async () => null }));
vi.mock('@/lib/rateLimitGlobal', () => ({ globalRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/rateLimit', () => ({ getClientIp: () => '1.2.3.4' }));
vi.mock('@/lib/websitePreCheck', async original => ({ ...await original(), canOfferWebsitePreCheck: async () => true }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: table => {
      const row = table === 'user_websites' ? { id: 'w', user_id: 'owner' }
        : table === 'website_contact_leads' ? { id: 'l', name: 'Anna' }
        : table === 'pre_checks' ? { id: 'p', token: 't', voice_notes: [{ text: 'csempe' }] } : {};
      const query = new Proxy({}, {
        get: (_, key) => {
          if (key === 'then') return resolve => resolve({ data: row, error: null });
          return value => { if (key === 'update') saved.push(value); return query; };
        },
      });
      return query;
    },
  }),
}));

const stateless = await import('../../src/app/api/pre-checks/generate-questions/route.js');
const stored = await import('../../src/app/api/pre-checks/[id]/generate-questions/route.js');
const website = await import('../../src/app/api/pro/[slug]/precheck/route.js');
const { FALLBACK_QUESTIONS } = await import('../../src/lib/websitePreCheck');

const request = body => ({ json: async () => body, headers: new Headers() });
const usedUp = () => Response.json({ code: 'AI_LIMIT' }, { status: 429 });
const enquiry = () => website.POST(request({ leadId: '00000000-0000-0000-0000-000000000000', description: 'A fürdőszobát újítanánk fel.' }), { params: Promise.resolve({ slug: 's' }) });

beforeEach(() => { block.mockReset(); generate.mockReset().mockResolvedValue([{ id: 'q1', text: 'AI?' }]); saved.length = 0; });

describe('pre-check questions count as an AI prompt', () => {
  it('refuses both app routes when the month is used up, without calling the model', async () => {
    block.mockImplementation(async () => usedUp());
    expect((await stateless.POST(request({ title: 'a', text: 'b' }))).status).toBe(429);
    expect((await stored.POST(request({}), { params: Promise.resolve({ id: 'p' }) })).status).toBe(429);
    expect(generate).not.toHaveBeenCalled();
  });
  it('counts a website visitor for the page owner', async () => {
    block.mockResolvedValue(null);
    expect((await enquiry()).status).toBe(200);
    expect(block).toHaveBeenCalledWith('owner');
    expect(saved[0].questions[0].text).toBe('AI?');
  });
  it('gives the visitor the standard questions when the owner has none left', async () => {
    block.mockImplementation(async () => usedUp());
    expect((await enquiry()).status).toBe(200);
    expect(generate).not.toHaveBeenCalled();
    expect(saved[0].questions[0]).toEqual(FALLBACK_QUESTIONS[0]);
  });
});
