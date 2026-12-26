/**
 * Cleans a `shared_with` value from a request. Only active members of the document's
 * collective can be named; personal documents cannot be shared this way.
 * @returns {Promise<{ ids: string[] } | { blocked: Response }>}
 */
export async function cleanSharedWith(admin, value, collectiveId) {
  if (value == null) return { ids: [] };
  if (!Array.isArray(value)) return { blocked: Response.json({ error: 'Érvénytelen megosztási lista.' }, { status: 400 }) };
  if (value.length === 0) return { ids: [] };
  if (!collectiveId) return { blocked: Response.json({ error: 'Személyes dokumentum nem osztható meg.' }, { status: 403 }) };

  const { data, error } = await admin.from('collective_members')
    .select('user_id')
    .eq('collective_id', collectiveId)
    .in('user_id', value)
    .eq('status', 'active');
  if (error) return { blocked: Response.json({ error: 'A megosztás ellenőrzése nem sikerült.' }, { status: 500 }) };
  return { ids: data.map(m => m.user_id) };
}

/** Takes a removed or blocked member off every document of the collective. */
export async function unshareMember(admin, collectiveId, userId) {
  for (const table of ['surveys', 'quotes']) {
    const { data } = await admin.from(table).select('id, shared_with')
      .eq('collective_id', collectiveId).contains('shared_with', [userId]);
    for (const doc of data || [])
      await admin.from(table).update({ shared_with: doc.shared_with.filter(id => id !== userId) }).eq('id', doc.id);
  }
}
