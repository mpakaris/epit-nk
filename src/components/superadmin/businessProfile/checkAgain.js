import { fetchJson } from '@/lib/api';

const API = '/api/superadmin/business-profile';

/** A fresh check with the same options as a saved one. Returns the new saved id. */
export async function checkAgain(id) {
  const { input, result } = await fetchJson(`${API}/${id}`, { quiet: true });
  // Once the business is known, ask for it by ID: no searching by name, same business for sure
  const ref = result.listing?.placeId || result.listing?.cid || input.ref || undefined;
  const fresh = await fetchJson(API, {
    method: 'POST', quiet: true,
    body: { ...input, ref, placeId: undefined, services: (input.services || []).join(', ') },
  });
  return fresh.savedId;
}
