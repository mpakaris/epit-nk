/**
 * May this user put this client on a document? In personal: their own clients. In a
 * collective: only its owner, with their own clients. Keeping the document's client, or
 * taking the one its project already has, is always fine. A superadmin is exempt.
 * `clientId` undefined means the request does not touch it; null means removing it.
 * Returns the response to send, or null.
 */
export async function clientBlock(admin, { clientId, userId, jobId, currentClientId, collectiveId, role }) {
  if (role === 'superadmin' || clientId === undefined || (clientId || null) === (currentClientId || null)) return null;

  if (jobId && clientId) {
    const { data: job } = await admin.from('jobs').select('*').eq('id', jobId).maybeSingle();
    if (job?.client_id === clientId) return null;
  }

  if (collectiveId) {
    const { data: mem } = await admin.from('collective_members').select('role')
      .eq('user_id', userId).eq('collective_id', collectiveId).eq('status', 'active').maybeSingle();
    if (mem?.role !== 'owner')
      return Response.json({ error: 'A kollektívában az ügyfelet csak a tulajdonos adhatja meg.' }, { status: 403 });
  }
  if (!clientId) return null;

  const { data: own } = await admin.from('clients').select('id')
    .eq('id', clientId).eq('owner_id', userId).is('deleted_at', null).maybeSingle();
  return own ? null : Response.json({ error: 'Az ügyfél nem található.' }, { status: 404 });
}
