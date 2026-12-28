import { describe, it, expect, vi } from 'vitest';
import { updateProposal, patchOf, sameProposal, isSuggestion, suggestionView } from '@/lib/itemProposal';

const item = { id: 'i', description: 'Festés', quantity: 4, unit: 'db', is_confirmed: true };

describe('AI proposals on survey items', () => {
  it('keeps only what really changes', () => {
    expect(updateProposal(item, { description: 'Festés', quantity: 6 })).toEqual({ action: 'update', patch: { quantity: 6 } });
    expect(updateProposal(item, { quantity: 4 })).toBe(null);
  });
  it('writes no field outside the list', () => {
    expect(patchOf({ patch: { quantity: 2, owner_id: 'x', is_confirmed: true } })).toEqual({ quantity: 2 });
  });
  it('compares proposals whatever the key order', () => {
    expect(sameProposal({ action: 'update', patch: { a: 1, b: 2 } }, { patch: { b: 2, a: 1 }, action: 'update' })).toBe(true);
    expect(sameProposal({ action: 'remove' }, { action: 'update', patch: {} })).toBe(false);
  });
  it('lists a proposed change for review and keeps the current values visible', () => {
    const changed = { ...item, proposed_change: { action: 'update', patch: { quantity: 6 } } };
    expect(isSuggestion(item)).toBe(false);
    expect(isSuggestion(changed)).toBe(true);
    expect(suggestionView(changed)).toMatchObject({ kind: 'update', item: { quantity: 6 }, before: { quantity: 4 } });
  });
});
