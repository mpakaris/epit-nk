import { describe, it, expect, vi, beforeEach } from 'vitest';

const { state } = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.test';
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL = 'https://files.test';
  return { state: {} };
});

const signed = vi.fn(async () => ({ data: { signedUrl: 'https://db.test/signed' } }));
const admin = {
  from(table) {
    const query = {
      select: () => query, eq: () => query, is: () => query,
      single: async () => ({ data: state[table] ?? null }),
      maybeSingle: async () => ({ data: state[table] ?? null }),
    };
    return query;
  },
  storage: { from: () => ({ createSignedUrl: signed }) },
};
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) } }) }));

const { invoiceFileRef, invoiceBucketPath, invoiceFileSrc } = await import('../../src/lib/invoiceFile');
const route = await import('../../src/app/api/invoices/[id]/file/route');

const ME = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const url = folder => `https://db.test/storage/v1/object/public/invoices/${folder}/a.jpg`;
const get = () => route.GET(new Request('http://app.test/api/invoices/i/file'), { params: Promise.resolve({ id: 'i' }) });

beforeEach(() => {
  signed.mockClear();
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, {
    invoices: { id: 'i', project_id: 'p', image_url: url(ME) },
    profiles: { role: 'user' },
    projects: { id: 'p', owner_id: 'me' },
  });
});

describe('attaching a file', () => {
  it('refuses another user’s folder, foreign hosts and climbing paths', () => {
    const me = { userId: ME, isSuperAdmin: false };
    expect(invoiceFileRef(url(OTHER), me)).toBeNull();
    expect(invoiceFileRef('https://evil.test/x.jpg', me)).toBeNull();
    expect(invoiceFileRef(`${url(ME)}/../../${OTHER}/a.jpg`, me)).toBeNull();
    expect(invoiceFileRef(url(ME), me).storage_path).toBe(`${ME}/a.jpg`);
    expect(invoiceFileRef(url(OTHER), { userId: ME, isSuperAdmin: true }).storage_path).toBe(`${OTHER}/a.jpg`);
  });
  it('leaves other files alone when rendering', () => {
    expect(invoiceFileSrc('https://files.test/a.jpg', 'i')).toBe('https://files.test/a.jpg');
    expect(invoiceFileSrc(url(ME), 'i', { mediaId: 'm' })).toBe('/api/invoices/i/file?media=m');
    expect(invoiceBucketPath('blob:https://db.test/x')).toBeNull();
  });
});

describe('GET /api/invoices/[id]/file', () => {
  it('redirects the project owner to a signed link', async () => {
    const res = await get();
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://db.test/signed');
    expect(res.headers.get('cache-control')).toContain('no-store');
  });
  it('refuses a stranger', async () => {
    state.projects = { id: 'p', owner_id: 'someone', collective_id: null };
    expect((await get()).status).toBe(403);
    expect(signed).not.toHaveBeenCalled();
  });
});
