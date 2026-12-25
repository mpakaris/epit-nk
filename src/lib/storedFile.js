/**
 * Server-side download of a file the app itself stored. URLs saved in the database can come
 * from a client, so anything outside our own storage is refused (server-side request forgery).
 */
export function isStoredFileUrl(value) {
  let url;
  try { url = new URL(value); } catch { return false; }
  const bases = [
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL,
    process.env.NEXT_PUBLIC_SUPABASE_URL && `${process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/public/invoices`,
  ].filter(Boolean);
  // url.href is normalised, so "/../" cannot climb out of a base path.
  return bases.some(base => url.href.startsWith(`${base.replace(/\/$/, '')}/`));
}

export async function fetchStoredFile(url, options = {}) {
  if (!isStoredFileUrl(url)) throw new Error('Not a stored file');
  return fetch(url, { ...options, redirect: 'error' });
}
