// Client dates of checked businesses. Server only, superadmin data.

const TABLE = 'business_profile_clients';
const day = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value)) ? value : null);

const toClient = (row) => ({ since: row.started_on, until: row.ended_on });

/** { since, until } from a request body. Only an explicit `since: null` clears; anything unreadable is refused. */
export function readDates(body) {
  if (body && body.since === null) return { dates: null };
  const since = day(body?.since);
  const until = body?.until ? day(body.until) : null;
  if (!since || (body?.until && !until) || (until && until < since)) return { error: 'Check the dates.' };
  return { dates: { since, until } };
}

/** cid → dates, for every current or former client. */
export async function allClients(admin) {
  const { data, error } = await admin.from(TABLE).select('cid, started_on, ended_on').is('deleted_at', null);
  if (error) throw new Error(error.message);
  return new Map(data.map(r => [r.cid, toClient(r)]));
}

export async function saveClient(admin, ownerId, cid, dates) {
  const row = dates
    ? { cid, owner_id: ownerId, started_on: dates.since, ended_on: dates.until, deleted_at: null }
    : null;
  const { error } = row
    ? await admin.from(TABLE).upsert(row, { onConflict: 'cid' })
    : await admin.from(TABLE).update({ deleted_at: new Date().toISOString() }).eq('cid', cid);
  if (error) throw new Error(error.message);
}

const DAY = 864e5;
const KEEP_AFTER_LEAVING = 365;

/** Whose old checks survive the yearly erasure: current clients, and former ones for 12 more months. */
export async function keptClients(admin, now = Date.now()) {
  const limit = new Date(now - KEEP_AFTER_LEAVING * DAY).toISOString().slice(0, 10);
  return [...await allClients(admin)].filter(([, c]) => !c.until || c.until >= limit).map(([cid]) => cid);
}

/** Cleared dates are erased for good after 30 days. */
export async function purgeClients(admin, now = Date.now()) {
  const { error } = await admin.from(TABLE).delete().lt('deleted_at', new Date(now - 30 * DAY).toISOString());
  if (error) throw new Error(error.message);
}
