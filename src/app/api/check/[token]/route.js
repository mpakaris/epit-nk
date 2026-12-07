import { createAdminClient } from '@/lib/supabase/admin';

// Public — no auth. Resolves a pre-check token for the client-facing stepper.
export async function GET(request, { params }) {
  const { token } = await params;
  if (!token) return Response.json({ error: 'invalid_token' }, { status: 400 });

  const admin = createAdminClient();
  const { data: preCheck } = await admin
    .from('pre_checks')
    .select('id, title, contact_name, questions, status, submitted_at')
    .eq('token', token)
    .is('deleted_at', null)
    .single();

  if (!preCheck) return Response.json({ error: 'invalid_token' }, { status: 404 });
  if (preCheck.status === 'submitted')
    return Response.json({ error: 'already_submitted' }, { status: 410 });
  if (preCheck.status === 'closed' || preCheck.status !== 'pending')
    return Response.json({ error: 'expired_token' }, { status: 410 });

  return Response.json({
    id:           preCheck.id,
    title:        preCheck.title,
    contact_name: preCheck.contact_name,
    questions:    preCheck.questions || [],
  });
}
