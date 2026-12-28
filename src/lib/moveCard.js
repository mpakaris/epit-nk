// A document handed to a team takes its whole project card along (migration 243).
const TABLES = ['surveys', 'quotes', 'projects'];

/** Withdrawn, expired or answered in the meantime. */
export const requestGone = () => Response.json({ error: 'A kérelem már nem függőben van.' }, { status: 409 });

/** Moves the card from `from`'s personal space. Returns null, or the refusal to answer with. */
export async function moveCard(admin, { table, documentId, from, to, collectiveId, requestId = null }) {
  const { error } = await admin.rpc('move_card_to_collective', {
    p_table: table, p_doc: documentId, p_from: from, p_to: to, p_collective: collectiveId, p_request: requestId,
  });
  if (!error) return null;
  if (error.message?.includes('request_gone')) return requestGone();
  return error.message?.includes('not_movable')
    ? Response.json({ error: 'A projekt nem helyezhető át: minta- vagy csak olvasható dokumentum van benne.' }, { status: 409 })
    : Response.json({ error: 'Hiba az áthelyezéskor.' }, { status: 500 });
}

/** True when a request is already waiting for any document on the same card. */
export async function cardHasPendingTransfer(admin, jobId, documentId) {
  const ids = [documentId];
  if (jobId) {
    for (const table of TABLES) {
      const { data } = await admin.from(table).select('id').eq('job_id', jobId).is('deleted_at', null);
      ids.push(...(data || []).map(row => row.id));
    }
  }
  const { data } = await admin.from('transfer_requests').select('id')
    .in('document_id', ids).eq('status', 'pending').limit(1);
  return !!data?.length;
}
