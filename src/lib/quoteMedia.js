import { apiFetch } from '@/lib/apiFetch';
import { processMediaFile } from '@/lib/mediaGate';
import { trackUpload } from '@/lib/uploadStatus';

/** Uploads files to a quote or one of its sections. Returns the new media rows. */
export function uploadQuoteMedia({ quoteId, files, ownerType, ownerId, isDocument = false, quiet = false }) {
  return trackUpload(async () => {
    const processed = isDocument ? files : await Promise.all(files.map(processMediaFile));
    const form = new FormData();
    processed.forEach(f => form.append('files', f));
    form.append('owner_type', ownerType);
    form.append('owner_id', ownerId);
    const res = await apiFetch(`/api/quotes/${quoteId}/media`, { quiet, method: 'POST', body: form });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Hiba');
    const { media } = await res.json();
    return media;
  });
}
