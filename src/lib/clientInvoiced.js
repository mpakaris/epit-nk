/**
 * What has been billed to a client in one workspace: the billing items of their projects,
 * cancelled ones left out. Money is for those who manage the project: your own in
 * personal and as a collective's owner, only your own documents for a contributor (R3).
 * The caller has already checked that the client is the user's.
 * Returns { total } or { error }.
 */
export async function clientInvoiced(admin, { clientId, userId, collectiveId }) {
  let ownOnly = !collectiveId;
  if (collectiveId) {
    const { data: mem, error } = await admin.from('collective_members').select('role')
      .eq('collective_id', collectiveId).eq('user_id', userId).eq('status', 'active').maybeSingle();
    if (error) return { error };
    if (!mem) return { total: 0 };
    ownOnly = mem.role !== 'owner';
  }
  const inWorkspace = query => {
    let q = collectiveId ? query.eq('collective_id', collectiveId) : query.is('collective_id', null);
    if (ownOnly) q = q.eq('owner_id', userId);
    return q.is('deleted_at', null);
  };

  const [projects, quotes] = await Promise.all([
    inWorkspace(admin.from('projects').select('id, client_id')),
    inWorkspace(admin.from('quotes').select('project_id').eq('client_id', clientId)),
  ]);
  if (projects.error || quotes.error) return { error: projects.error || quotes.error };

  // The same projects the client page lists: the client's own, or reached through their quotes
  const quoted = new Set((quotes.data || []).map(q => q.project_id).filter(Boolean));
  const ids = (projects.data || []).filter(p => p.client_id === clientId || quoted.has(p.id)).map(p => p.id);
  if (!ids.length) return { total: 0 };

  const items = await admin.from('payment_plan_items').select('amount_huf').in('project_id', ids).neq('status', 'cancelled');
  if (items.error) return { error: items.error };
  return { total: (items.data || []).reduce((sum, i) => sum + Number(i.amount_huf || 0), 0) };
}
