import { createAdminClient } from '@/lib/supabase/admin';

/**
 * What the holder of a pre-check link may see. Shared by the public page and
 * /api/check/[token], so the page does not have to call its own API over the network.
 * Returns { data } or { error, status }.
 */
export async function getPublicPreCheck(token) {
  if (!token) return { error: 'invalid_token', status: 400 };

  const { data: preCheck } = await createAdminClient()
    .from('pre_checks')
    .select('id, title, contact_name, questions, status, submitted_at')
    .eq('token', token)
    .is('deleted_at', null)
    .single();

  if (!preCheck) return { error: 'invalid_token', status: 404 };
  if (preCheck.status === 'submitted') return { error: 'already_submitted', status: 410 };
  if (preCheck.status !== 'pending') return { error: 'expired_token', status: 410 };

  return {
    data: {
      id:           preCheck.id,
      title:        preCheck.title,
      contact_name: preCheck.contact_name,
      questions:    preCheck.questions || [],
    },
  };
}
