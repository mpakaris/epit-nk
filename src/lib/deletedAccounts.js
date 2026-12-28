// An address whose account was deleted may not register again (migration 233).

/** @returns {Promise<string|null>} the deleted account's id, or null. Throws if it cannot tell. */
export async function deletedAccountId(admin, email) {
  const { data, error } = await admin.rpc('deleted_account_id', { p_email: email });
  if (error) throw new Error(`Deleted account lookup: ${error.message}`);
  return data || null;
}
