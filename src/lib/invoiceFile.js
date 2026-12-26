// Files in the private `invoices` bucket. The database keeps the storage URL as the file's
// identifier; browsers reach the file through /api/invoices/[id]/file, which checks access.
import { isStoredFileUrl } from './storedFile';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const bucketBase = () => {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base ? `${base.replace(/\/$/, '')}/storage/v1/object/public/invoices/` : null;
};

/** "<folder>/<file>" for a URL in the invoices bucket, otherwise null. */
export function invoiceBucketPath(value) {
  const base = bucketBase();
  if (!base || typeof value !== 'string') return null;
  let path;
  try {
    const { href } = new URL(value); // normalised, so "/../" cannot climb out
    if (!href.startsWith(base)) return null;
    path = decodeURIComponent(href.slice(base.length));
  } catch { return null; }
  const parts = path.split('/');
  return parts.length === 2 && parts.every(p => p && p !== '.' && p !== '..') && !path.includes('?') ? path : null;
}

/** What to put in src/href. Files outside the bucket (R2, demo previews) stay as they are. */
export function invoiceFileSrc(url, invoiceId, { mediaId, download } = {}) {
  if (!invoiceId || !invoiceBucketPath(url)) return url;
  const query = new URLSearchParams();
  if (mediaId && mediaId !== 'legacy') query.set('media', mediaId);
  if (download) query.set('download', '1');
  return `/api/invoices/${invoiceId}/file${query.size ? `?${query}` : ''}`;
}

/**
 * Checks a file reference sent by a client before it is stored. A user may only attach a
 * bucket file from their own folder (the superadmin also uploads for the impersonated user).
 * @returns {{ image_url: string, storage_path: string }|null} null when refused
 */
export function invoiceFileRef(url, { userId, isSuperAdmin }) {
  if (!url) return { image_url: '', storage_path: '' };
  const path = invoiceBucketPath(url);
  if (path) {
    const folder = path.split('/')[0];
    if (folder !== userId && !(isSuperAdmin && UUID.test(folder))) return null;
    return { image_url: url, storage_path: path };
  }
  return isStoredFileUrl(url) && !url.includes('/storage/v1/') ? { image_url: url, storage_path: '' } : null;
}
