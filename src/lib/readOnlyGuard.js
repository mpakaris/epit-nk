// Read-only (downgrade-locked) documents may be deleted as a whole, but never changed.
// Every mutation on a document or one of its sub-resources goes through one of these.

const READ_ONLY_BODY = {
  error: 'Ez a dokumentum csak olvasható. Prémium csomagra váltva újra szerkeszthetővé válik.',
  read_only: true,
};

/** Returns a 403 Response when the already-loaded document is read-only, otherwise null. */
export function readOnlyResponse(doc, role) {
  if (role === 'superadmin' || !doc?.is_read_only) return null;
  return Response.json(READ_ONLY_BODY, { status: 403 });
}

/**
 * Same as readOnlyResponse, but loads the parent document first.
 * Fails closed when the lookup errors. A missing parent returns null (the route handles 404).
 */
export async function checkReadOnly(admin, table, docId, role) {
  if (role === 'superadmin' || !docId) return null;
  const { data, error } = await admin.from(table).select('is_read_only').eq('id', docId).maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return readOnlyResponse(data, role);
}
