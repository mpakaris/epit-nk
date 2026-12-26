// What a collective contributor may not do. The server's answer for it is always the same,
// so every screen can show one translated sentence (docs/design/feedback.md).

export const OWNER_ONLY = 'OWNER_ONLY';

export const ownerOnlyResponse = () =>
  Response.json({ error: 'Ezt csak a tulajdonos teheti meg.', code: OWNER_ONLY }, { status: 403 });

/** Former and blocked members lose access to their own entries too. */
export async function isActiveMember(admin, collectiveId, userId) {
  const { data } = await admin.from('collective_members').select('role')
    .eq('collective_id', collectiveId).eq('user_id', userId).eq('status', 'active').maybeSingle();
  return !!data;
}

/** True when no id is given, or the row with that id hangs under this parent. */
export async function rowBelongs(admin, table, id, column, parentId) {
  if (!id) return true;
  const { data } = await admin.from(table).select('id').eq('id', id).eq(column, parentId).maybeSingle();
  return !!data;
}

/**
 * True when anything under `parentId` was made by somebody else, so removing the parent would
 * destroy or move it. A failed lookup or an unknown creator counts as somebody else's.
 * children: [table, column pointing to the parent, creator column]
 */
export async function holdsOthersRows(admin, userId, parentId, children) {
  const results = await Promise.all(children.map(([table, column, creator]) =>
    admin.from(table).select(creator).eq(column, parentId)));
  return results.some(({ data, error }, i) => error || (data || []).some(row => row[children[i][2]] !== userId));
}

/** 423 once the client has accepted or rejected the offer: the screens lock it, so must the server. */
export async function closedOfferResponse(admin, quoteId, role) {
  if (role === 'superadmin') return null;
  const { data } = await admin.from('quotes').select('status').eq('id', quoteId).maybeSingle();
  if (data?.status !== 'accepted' && data?.status !== 'rejected') return null;
  return Response.json({ error: 'Az elfogadott vagy elutasított ajánlat nem módosítható.', code: 'OFFER_CLOSED' }, { status: 423 });
}

/**
 * Who owns a survey, offer or project. In a collective the creator counts for nothing: a document
 * transferred in belongs to owner_id (and the collective's owner). Without collective_id in the row
 * the creator does not count either.
 */
export function isDocOwner(doc, userId) {
  if (!doc || !userId) return false;
  return doc.owner_id === userId || (doc.collective_id === null && doc.created_by === userId);
}
