/**
 * The account a destructive console action is meant for. Looked up by id, and the email the
 * superadmin saw must still be its email: never a pattern match, never a superadmin.
 */
export async function accountTarget(admin, { userId, email }, { allowDeleted = false } = {}) {
  const refuse = (error, status) => ({ response: Response.json({ error }, { status }) });
  if (!userId || !email) return refuse('userId and email are required', 400);
  const { data: profile } = await admin.from('profiles').select('id, email, display_name, role, deleted_at').eq('id', userId).maybeSingle();
  if (!profile) return refuse('User not found', 404);
  if (profile.role === 'superadmin') return refuse('Not for a superadmin', 403);
  if (profile.deleted_at && !allowDeleted) return refuse('This account is already deleted', 409);
  if (profile.email?.toLowerCase() !== String(email).trim().toLowerCase()) return refuse('The email no longer matches this account. Reload the page.', 409);
  return { profile };
}
