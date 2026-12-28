// Saved checks, so a result can be shown again without new searches. Server only, superadmin data.
import { keptClients, purgeClients } from './clients';

const TABLE = 'business_profile_checks';
export const LIST_LIMIT = 1000;

export const isId = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value || '');

/** The new row's id, or null: a failed save must not lose a result already paid for. */
export async function saveCheck(admin, ownerId, input, result) {
  const { data, error } = await admin.from(TABLE).insert({ owner_id: ownerId, input, result, place_id: result.listing?.placeId ?? null, cid: result.listing?.cid ?? null }).select('id').single();
  if (error) console.error('Saving the profile check failed:', error.message);
  return data?.id || null;
}

export async function listChecks(admin) {
  const { data, error } = await admin.from(TABLE).select('id, created_at, place_id, cid, location:input->>location, asked:input->>name, ref:input->>ref, ranking:input->withRanking, full:input->full, activity:input->activity, listed:result->listing->>name, found:result->found, score:result->score->value')
    .is('deleted_at', null).order('created_at', { ascending: false }).limit(LIST_LIMIT);
  if (error) throw new Error(error.message);
  return data.map(({ id, created_at, place_id, cid, location, asked, ref, ranking, full, activity, listed, found, score }) => ({
    id, createdAt: created_at, name: listed || asked || ref, asked, ref, location, found, score: score ?? null, placeId: place_id, cid,
    fetched: found ? ['profile', ranking && 'ranking', (full || activity) && 'full check', activity && 'activity'].filter(Boolean) : [],
  }));
}

export async function readCheck(admin, id) {
  const { data, error } = await admin.from(TABLE).select('id, input, result, created_at').eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { id: data.id, createdAt: data.created_at, input: data.input, result: data.result } : null;
}

export async function removeCheck(admin, id) {
  const { data, error } = await admin.from(TABLE).update({ deleted_at: new Date().toISOString() })
    .eq('id', id).is('deleted_at', null).select('id');
  if (error) throw new Error(error.message);
  return data.length > 0;
}

const DAY = 864e5;

/**
 * Names and phone numbers of real people: erased 30 days after deletion, and after a year at the latest.
 * Clients are kept past the year, or the "before us" starting point would disappear.
 */
export async function purgeChecks(admin, now = Date.now()) {
  const ago = (days) => new Date(now - days * DAY).toISOString();
  await purgeClients(admin, now);
  const clients = (await keptClients(admin, now)).filter(cid => /^\d+$/.test(cid));
  const deleted = await admin.from(TABLE).delete().lt('deleted_at', ago(30)).select('id');
  let old = admin.from(TABLE).delete().lt('created_at', ago(365));
  // "not in" alone would also spare rows without a cid
  if (clients.length) old = old.or(`cid.is.null,cid.not.in.(${clients.join(',')})`);
  const aged = await old.select('id');
  const error = deleted.error || aged.error;
  if (error) throw new Error(error.message);
  return deleted.data.length + aged.data.length;
}

export const HISTORY_LIMIT = 100;

/** All saved checks of the business this one belongs to, oldest first. Empty without a profile. */
export async function businessChecks(admin, id) {
  const one = await admin.from(TABLE).select('cid').eq('id', id).is('deleted_at', null).maybeSingle();
  if (one.error) throw new Error(one.error.message);
  if (!one.data?.cid) return { cid: null, checks: [] };
  const { data, error } = await admin.from(TABLE).select('id, result, created_at').eq('cid', one.data.cid)
    .is('deleted_at', null).order('created_at', { ascending: false }).limit(HISTORY_LIMIT);
  if (error) throw new Error(error.message);
  return { cid: one.data.cid, checks: data.map(r => ({ id: r.id, createdAt: r.created_at, result: r.result })).reverse() };
}

/** Photo dates already paid for in earlier checks of this business. */
export async function knownPhotoDates(admin, cid) {
  if (!cid) return new Map();
  const { data, error } = await admin.from(TABLE).select('photos:result->activity->photos').eq('cid', cid)
    .order('created_at', { ascending: false }).limit(HISTORY_LIMIT);
  if (error) return new Map();
  return new Map(data.flatMap(r => r.photos || []).map(p => [p.key, p]));
}

/** The "before us" check: the last one up to the client's first day, however long ago that is. */
export async function withBaseline(admin, cid, checks, since) {
  const { data, error } = await admin.from(TABLE).select('id, result, created_at').eq('cid', cid).is('deleted_at', null)
    .lte('created_at', `${since}T23:59:59.999Z`).order('created_at', { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  const [row] = data;
  if (!row || checks.some(c => c.id === row.id)) return checks;
  return [{ id: row.id, createdAt: row.created_at, result: row.result }, ...checks];
}
