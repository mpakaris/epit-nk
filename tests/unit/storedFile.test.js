import { describe, it, expect, vi, beforeAll } from 'vitest';
import { isStoredFileUrl, fetchStoredFile } from '../../src/lib/storedFile';

beforeAll(() => {
  vi.stubEnv('NEXT_PUBLIC_R2_PUBLIC_URL', 'https://files.example.test');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.test');
});

describe('stored file URLs', () => {
  it('accepts our own storage', () => {
    expect(isStoredFileUrl('https://files.example.test/u/a.pdf')).toBe(true);
    expect(isStoredFileUrl('https://db.example.test/storage/v1/object/public/invoices/u/a.jpg')).toBe(true);
  });
  it.each([
    'http://169.254.169.254/latest/meta-data',
    'http://localhost:3000/api/superadmin/data',
    'https://files.example.test.evil.test/a.pdf',
    'https://files.example.test@evil.test/a.pdf',
    'https://db.example.test/rest/v1/profiles',
    'https://db.example.test/storage/v1/object/public/invoices/../../../../../rest/v1/profiles',
    'file:///etc/passwd',
    '',
  ])('refuses %s', url => expect(isStoredFileUrl(url)).toBe(false));
  it('never calls out for a refused URL', async () => {
    const spy = vi.fn();
    vi.stubGlobal('fetch', spy);
    await expect(fetchStoredFile('http://localhost/')).rejects.toThrow();
    expect(spy).not.toHaveBeenCalled();
  });
});
