import { describe, it, expect } from 'vitest';
import { changesClosedTerms } from '@/lib/closedOffer';

const quote = { status: 'accepted', client_id: 'c1', title: 'Fürdő', valid_until: '2027-01-01', location: null };

describe('what the client agreed to on a closed offer', () => {
  it('refuses another client, title or validity', () => {
    for (const update of [{ client_id: 'c2' }, { title: 'Konyha' }, { valid_until: '2027-02-01' }])
      expect(changesClosedTerms(quote, update)).toBe(true);
  });
  it('allows an unchanged value, a blank being filled and a draft', () => {
    expect(changesClosedTerms(quote, { title: 'Fürdő', location: 'Pécs' })).toBe(false);
    expect(changesClosedTerms({ ...quote, status: 'draft' }, { title: 'Konyha' })).toBe(false);
  });
});
