/** A message between two members of a collective: first message and reply go the same way. */

import { logAudit } from '@/lib/audit';
import { createNotification } from '@/lib/notificationService';
import { findOrCreateDirectThread, insertMessage, truncateForNotif } from '@/lib/messageService';
import { isUuid, notTeammates, shareActiveCollective } from '@/lib/threadGuards';

export async function sendDirectMessage(admin, { user, recipientId, threadId = null, message }) {
  if (!isUuid(recipientId) || !await shareActiveCollective(admin, user.id, recipientId)) {
    logAudit({ entityId: user.id, userId: user.id, userName: user.email, action: 'Direct message refused', targetType: 'thread', targetId: threadId });
    return notTeammates();
  }

  const { data: sender } = await admin.from('profiles').select('display_name, company_name').eq('id', user.id).single();
  const senderName = sender?.company_name || sender?.display_name || '—';

  let id = threadId, msg;
  try {
    id ??= await findOrCreateDirectThread(admin, user.id, recipientId);
    msg = await insertMessage(admin, { threadId: id, senderUserId: user.id, senderType: 'user', body: message.trim() });
  } catch (e) {
    logAudit({ entityId: user.id, userId: user.id, userName: senderName, action: 'Direct message send failed', targetType: 'thread', targetId: id, details: { error: e.message } });
    return Response.json({ error: 'Az üzenetet nem sikerült elküldeni.' }, { status: 500 });
  }

  try {
    await createNotification(admin, {
      userId: recipientId, type: 'direct_message',
      title: senderName, body: truncateForNotif(message.trim()),
      link: '/uzenetek', sourceType: 'thread', sourceId: id,
    });
  } catch { /* the message is saved; a failed notification must not make the sender send it twice */ }

  logAudit({ entityId: user.id, userId: user.id, userName: senderName, action: 'Direct message sent', targetType: 'thread', targetId: id, details: { recipient_user_id: recipientId } });
  return Response.json({ ok: true, thread_id: id, message: msg });
}
