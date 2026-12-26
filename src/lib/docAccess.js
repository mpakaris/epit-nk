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
