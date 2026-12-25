import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkGate } from '@/lib/checkGate';
import { deleteFromR2 } from '@/lib/r2';
import { logAudit } from '@/lib/audit';

export async function DELETE(request, { params }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('role, display_name, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id).single();

  const gate = checkGate(profile, 'upload_quotes');
  if (!gate.allowed)
    return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

  const { id } = await params;

  const { data: record } = await admin.from('uploaded_quotes')
    .select('id, owner_id, file_name, r2_key')
    .eq('id', id).single();

  if (!record) return Response.json({ error: 'Nem található.' }, { status: 404 });
  if (record.owner_id !== user.id) return Response.json({ error: 'Hozzáférés megtagadva.' }, { status: 403 });

  const { error: delErr } = await admin.from('uploaded_quotes').delete().eq('id', id);
  if (delErr) return Response.json({ error: delErr.message }, { status: 500 });

  // Clean up R2 object (best-effort, non-fatal)
  if (record.r2_key) {
    deleteFromR2(record.r2_key).catch(err =>
      console.error('[uploaded-quotes] R2 cleanup failed:', err.message)
    );
  }

  logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
    action: 'uploaded_quote.deleted', targetType: 'uploaded_quote',
    targetId: id, targetName: record.file_name });

  return Response.json({ ok: true });
}
