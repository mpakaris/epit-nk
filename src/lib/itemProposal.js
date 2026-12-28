// AI changes to survey items wait for the contractor: a new item is `is_confirmed: false`,
// a change to an existing one sits in `proposed_change` until accepted or rejected.

const PATCH_FIELDS = ['description', 'unit', 'entry_type', 'quantity', 'suggested_unit_price_huf', 'suggested_price_huf', 'is_price_estimated'];
/** Editing any of these by hand outdates an open proposal. */
export const CONTENT_FIELDS = [...PATCH_FIELDS, 'notes', 'steps', 'pricing_product_id', 'pricing_product_name', 'pricing_product_url', 'pricing_product_image_url'];
const MAX_LENGTH = { description: 5000, unit: 30 };

export const removeProposal = { action: 'remove' };

/** The proposal for what `patch` would change on `item`, or null when it changes nothing. */
export function updateProposal(item, patch) {
  const changed = {};
  for (const key of PATCH_FIELDS) {
    if (!(key in patch)) continue;
    const value = MAX_LENGTH[key] && patch[key] ? String(patch[key]).slice(0, MAX_LENGTH[key]) : patch[key];
    if (value !== (item[key] ?? null)) changed[key] = value;
  }
  return Object.keys(changed).length ? { action: 'update', patch: changed } : null;
}

/** The fields an accepted update writes; nothing outside the list gets through. */
export const patchOf = (proposal) =>
  Object.fromEntries(Object.entries(proposal?.patch || {}).filter(([key]) => PATCH_FIELDS.includes(key)));

// The database reorders JSON keys, so compare them sorted
const canonical = (v) => (v && typeof v === 'object'
  ? `{${Object.keys(v).sort().map(k => `${k}:${canonical(v[k])}`).join(',')}}`
  : JSON.stringify(v));
export const sameProposal = (a, b) => canonical(a ?? null) === canonical(b ?? null);

export const isSuggestion = (item) => item.is_confirmed === false || !!item.proposed_change;

/** What a suggestion row shows: `kind` is new, update or remove; `before` is the current text. */
export function suggestionView(item) {
  const proposal = item.proposed_change;
  if (!proposal) return { kind: 'new', item, before: null };
  return { kind: proposal.action, item: { ...item, ...patchOf(proposal) }, before: proposal.action === 'update' ? item : null };
}
