// The one thing kept of a deleted account: its address, for 12 months, so that it cannot
// collect a second free trial (handle_new_user reads trial_emails).
export const KEEP_MONTHS = 12;

export async function rememberDeletedEmail(admin, userId, email) {
  if (!email?.includes('@')) return; // already soft-deleted: the address was kept then
  const expires = new Date();
  expires.setMonth(expires.getMonth() + KEEP_MONTHS);
  const { error } = await admin.from('trial_emails').upsert(
    { email: email.trim().toLowerCase(), user_id: userId, expires_at: expires.toISOString() },
    { onConflict: 'email' },
  );
  if (error) throw new Error(`The account was not deleted: ${error.message}`);
}
