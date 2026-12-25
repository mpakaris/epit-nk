// What a pre-check hands over to the survey or offer made from it.

// The client's answers as plain text, in the order of the questions
export function preCheckText({ questions, answers, client_note } = {}) {
  const byId = new Map((answers || []).map(a => [a.question_id, a.value]));
  const lines = (questions || [])
    .map(q => [q.text, String(byId.get(q.id) ?? '').trim()])
    .filter(([, value]) => value)
    .map(([question, value]) => `${question}\n${value}`);
  if (client_note?.trim()) lines.push(client_note.trim());
  return lines.join('\n\n');
}

/**
 * The caller's own pre-check in the same workspace, or nothing.
 * Returns { fields: { pre_check_id }, text }. An unknown ID is ignored: the document is still created.
 */
export async function preCheckLink(admin, { preCheckId, userId, collectiveId }) {
  const none = { fields: {}, text: '' };
  if (!preCheckId) return none;
  const { data } = await admin.from('pre_checks').select('*')
    .eq('id', preCheckId).eq('owner_id', userId).is('deleted_at', null).maybeSingle();
  if (!data || (data.collective_id || null) !== (collectiveId || null)) return none;
  return { fields: { pre_check_id: data.id }, text: preCheckText(data) };
}
