import { describe, it, expect } from 'vitest';
import { defaultTerms } from '@/lib/termsSelection';

describe('terms ticked when sending an offer', () => {
  const quote = { terms_attachments: [{ id: 'a', attached: true }, { id: 'b', attached: false }, { id: 'c' }] };
  it('follows each file’s switch and the profile setting', () => {
    expect(defaultTerms(quote, true)).toEqual({ profileTerms: true, fileIds: ['a', 'c'] });
    expect(defaultTerms({ ...quote, attach_profile_terms: false }, true).profileTerms).toBe(false);
    expect(defaultTerms(quote, false).profileTerms).toBe(false);
  });
});
