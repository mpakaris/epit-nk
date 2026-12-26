// How many rows one request may carry. Generous for real work, small enough to stop abuse.
export const LIST_LIMITS = {
  entries: 500,        // template lines
  entry_ids: 500,      // survey entries picked for import
  questions: 50,
  voice_notes: 50,
  answers: 100,
  splits: 100,
  collectiveShares: 50,
  memberIds: 100,
  photo_ids: 100,
  add_photo_ids: 100,
  ids: 500,            // notifications marked as read
  sections: 30,        // website sections
  work_types: 50,
};

/** A 400 response when a list in `body` is over its limit, otherwise null. */
export function listLimitBlock(body) {
  for (const [key, max] of Object.entries(LIST_LIMITS)) {
    const list = body?.[key];
    if (Array.isArray(list) && list.length > max)
      return Response.json({ error: `Túl sok tétel egy kérésben (${key}: legfeljebb ${max}).` }, { status: 400 });
  }
  return null;
}
