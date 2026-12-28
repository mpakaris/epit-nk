import { deleteFromR2, r2PublicUrl } from '@/lib/r2';

// One stored file can be pointed at by several documents (a duplicate, a survey's photo on a
// quote), so nothing deletes a file directly: remove the row, then call deleteFileIfUnused.

/** Every column that holds the storage key of a file. A new one belongs here. */
const KEY_COLUMNS = [
  ['survey_media', 'drive_file_id'],
  ['media_items', 'r2_key'],
  ['pre_check_media', 'r2_key'],
  ['diary_photos', 'drive_file_id'],
  ['payment_item_files', 'storage_path'],
  ['image_library', 'r2_key'],
  ['uploaded_quotes', 'r2_key'],
  ['wa_messages', 'r2_key'],
];

/** True while anything still points at the file. A failed lookup counts as "in use". */
export async function isFileInUse(admin, key) {
  const lookups = [
    ...KEY_COLUMNS.map(([table, column]) => admin.from(table).select('id').eq(column, key).limit(1)),
    admin.from('quotes').select('id').contains('terms_attachments', JSON.stringify([{ r2_key: key }])).limit(1),
    admin.from('quotes').select('id').eq('custom_terms_pdf_url', r2PublicUrl(key)).limit(1),
    admin.from('profiles').select('id').eq('terms_pdf_url', r2PublicUrl(key)).limit(1),
  ];
  const results = await Promise.all(lookups);
  return results.some(({ data, error }) => !!error || data.length > 0);
}

/** Deletes a stored file once nothing points at it. Call it after removing the row. */
export async function deleteFileIfUnused(admin, key) {
  if (!key || await isFileInUse(admin, key)) return false;
  await deleteFromR2(key);
  return true;
}

export async function safeDeleteMediaItem(admin, mediaItemId) {
  const { data: item } = await admin
    .from('media_items').select('r2_key').eq('id', mediaItemId).single();
  if (!item) return;

  await admin.from('media_items').delete().eq('id', mediaItemId);
  await deleteFileIfUnused(admin, item.r2_key).catch(() => {});
}
