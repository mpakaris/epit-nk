// Personal data of a deleted account that lives outside its documents.
import { anonymizeAuditTrail } from '@/lib/auditRetention';

const GONE = 'Törölt felhasználó';

async function run(query) {
  const { error } = await query;
  if (error) throw new Error(`The account was not deleted: ${error.message}`);
}

export async function erasePersonalData(admin, userId, email) {
  const address = email?.includes('@') ? email.trim().toLowerCase() : null;

  await run(admin.from('email_logs').delete().eq('user_id', userId));
  await run(admin.from('collective_invitations').delete().eq('user_id', userId));
  if (address) {
    await run(admin.from('email_logs').delete().eq('to_email', address));
    await run(admin.from('collective_invitations').delete().eq('email', address));
  }

  const { data: phones } = await admin.from('wa_accounts').select('phone_number').eq('user_id', userId);
  const numbers = (phones || []).map(p => p.phone_number).filter(Boolean);
  if (numbers.length) {
    for (const table of ['wa_messages', 'wa_conversations', 'wa_processing_queue', 'wa_ai_calls', 'wa_ai_usage']) {
      await run(admin.from(table).delete().in('phone_number', numbers));
    }
    await run(admin.from('wa_accounts').delete().eq('user_id', userId));
  }

  await run(admin.from('templates').delete().eq('owner_id', userId).is('collective_id', null));
  await run(admin.from('uploaded_quotes').delete().eq('owner_id', userId));
  await run(admin.from('appointments').delete().eq('owner_id', userId).is('collective_id', null));
  // The AI log keeps model, tokens and cost; what was typed, read and answered goes
  await run(admin.from('wa_ai_usage').update({ prompt_text: null, response_text: null }).eq('user_id', userId));
  await run(admin.from('notifications').delete().eq('user_id', userId));
  await run(admin.from('password_reset_tokens').delete().eq('user_id', userId));
  await run(admin.from('ideas').update({ author_name: GONE }).eq('author_id', userId));

  // The audit trail stays for its year, without the personal data
  await anonymizeAuditTrail(admin, userId, email);
}

/** The team made for the free trial is named after the person: closed if nobody else is in it. */
export async function closeOwnTeam(admin, userId) {
  const { data: owned } = await admin.from('collective_members').select('collective_id, collectives(is_inclusive)')
    .eq('user_id', userId).eq('role', 'owner');
  for (const { collective_id: id, collectives } of owned || []) {
    if (!collectives?.is_inclusive) continue;
    const { data: others } = await admin.from('collective_members').select('user_id').eq('collective_id', id).neq('user_id', userId);
    if (others?.length) continue;
    await run(admin.from('collectives').update({ name: GONE, status: 'deleted', deleted_at: new Date().toISOString() }).eq('id', id));
  }
}
