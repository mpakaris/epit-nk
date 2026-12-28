/** Who may write which message. Every check refuses when its lookup fails. */

import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { LIMIT } from '@/lib/textLimits';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = value => typeof value === 'string' && UUID.test(value);

const refuse = (status, error) => Response.json({ error }, { status });

export const textBlock = message => {
  if (typeof message !== 'string' || !message.trim()) return refuse(400, 'Az üzenet üres.');
  return message.length > LIMIT.text ? refuse(400, `Az üzenet legfeljebb ${LIMIT.text} karakter lehet.`) : null;
};

/** True when both are active members of at least one common collective. */
export async function shareActiveCollective(admin, userA, userB) {
  if (!isUuid(userA) || !isUuid(userB)) return false;
  const mine = await admin.from('collective_members').select('collective_id').eq('user_id', userA).eq('status', 'active');
  if (mine.error || !mine.data?.length) return false;
  const theirs = await admin.from('collective_members').select('collective_id').eq('user_id', userB).eq('status', 'active')
    .in('collective_id', mine.data.map(m => m.collective_id)).limit(1);
  return !theirs.error && !!theirs.data?.length;
}

export const notTeammates = () => refuse(403, 'Csak a kollektívád aktív tagjainak küldhetsz üzenetet.');

/** A collective thread may only be tied to a document of that collective. */
export async function collectiveDocBlock(admin, collectiveId, { projectId, quoteId }) {
  if (projectId && quoteId) return refuse(400, 'Érvénytelen kérés.');
  const [table, id] = projectId ? ['projects', projectId] : ['quotes', quoteId];
  if (!id) return null;
  if (!isUuid(id)) return refuse(404, 'A dokumentum nem található.');
  const { data, error } = await admin.from(table).select('id')
    .eq('id', id).eq('collective_id', collectiveId).is('deleted_at', null).maybeSingle();
  return error || !data ? refuse(404, 'A dokumentum nem található.') : null;
}

/** Messages to a client are sent by mail, so they are limited. */
export async function clientMailBlock(userId) {
  const { allowed } = await globalRateLimit(`client-message:${userId}`, { limit: 30, windowSec: 3600 });
  return allowed ? null : refuse(429, 'Túl sok üzenet. Próbáld újra egy óra múlva.');
}
