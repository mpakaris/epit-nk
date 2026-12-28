import { describe, it, expect } from 'vitest';
import { changesClosedTerms } from '@/lib/closedOffer';

const accepted = { status: 'accepted', tax_percent: 27, payment_method: 'átutalás', warranty_months: 0, offer_terms_text: null };

describe('terms of a closed offer', () => {
  it.each([{ tax_percent: 0 }, { payment_method: 'készpénz' }, { payment_method: null }])('refuses %o', update => {
    expect(changesClosedTerms(accepted, update)).toBe(true);
    expect(changesClosedTerms({ ...accepted, status: 'rejected' }, update)).toBe(true);
  });
  it.each([{ tax_percent: 27 }, { title: 'új' }, { warranty_months: 12 }, { offer_terms_text: 'x' }, { status: 'draft', tax_percent: 0 }])('allows %o', update => {
    expect(changesClosedTerms(accepted, update)).toBe(false);
  });
  it('leaves an open offer alone', () => {
    expect(changesClosedTerms({ ...accepted, status: 'sent' }, { tax_percent: 0 })).toBe(false);
  });
});
