// getEffectiveTier lives in featureGates.js — no server deps, safe for client + server.
// Re-exported here so server-side callers can keep importing from one place.
export { getEffectiveTier } from './featureGates';

import { getEffectiveTier } from './featureGates';

/**
 * Returns true if the profile has active Premium access (paid premium OR unexpired trial).
 * Kept for backwards compatibility — delegates to getEffectiveTier.
 */
export function isEffectivePremium(profile) {
  return getEffectiveTier(profile) === 'premium';
}

/**
 * Checks whether a Basic user has reached the per-document section limit.
 * Premium/Trial users and collective context are always allowed.
 * Returns { allowed: boolean, count: number, limit: number }
 *
 * @param {object}  admin        - Supabase admin client
 * @param {string}  docId        - Parent document UUID
 * @param {string}  sectionTable - 'survey_entries' | 'quote_sections' | 'project_rooms'
 * @param {string}  fkCol        - Foreign-key column name in sectionTable (e.g. 'survey_id')
 * @param {object}  profile      - Must include role, is_subscription_premium, subscription_tier, trial_ends_at
 * @param {boolean} inCollective - True when the document belongs to a collective workspace
 */
export async function checkSectionLimit(admin, docId, sectionTable, fkCol, profile, inCollective) {
  if (profile.role === 'superadmin' || isEffectivePremium(profile) || inCollective)
    return { allowed: true };
  const [countRes, configRes] = await Promise.all([
    admin.from(sectionTable).select('id', { count: 'exact', head: true }).eq(fkCol, docId),
    admin.from('pricing_config').select('value').eq('key', 'basic_max_sections').single(),
  ]);
  const count = countRes.count ?? 0;
  const limit = Number(configRes.data?.value ?? 10);
  return { allowed: count < limit, count, limit };
}

/**
 * Checks whether a section has room for one more item (safety ceiling, all tiers).
 * Returns { allowed: boolean, count: number, limit: number }
 *
 * @param {object} admin      - Supabase admin client
 * @param {string} sectionId  - Section UUID
 * @param {string} entryTable - Table containing items (e.g. 'quote_entries')
 * @param {string} fkCol      - FK column pointing to the section (e.g. 'section_id')
 */
export async function checkItemLimit(admin, sectionId, entryTable, fkCol) {
  const [countRes, configRes] = await Promise.all([
    admin.from(entryTable).select('id', { count: 'exact', head: true }).eq(fkCol, sectionId),
    admin.from('pricing_config').select('value').eq('key', 'max_items_per_section').single(),
  ]);
  const count = countRes.count ?? 0;
  const limit = Number(configRes.data?.value ?? 100);
  return { allowed: count < limit, count, limit };
}

/**
 * Returns effective media limits for an upload context.
 * In collective context, the owner's tier applies (not the caller's).
 * Superadmins bypass all limits.
 *
 * Tier limits:
 *   free    → cannot upload anything (all zeros)
 *   basic   → 10 photos/section, 20 photos/document, 0 videos, 20 MB photo input
 *   premium → 25 photos/section, 100 photos/document, 5 videos, 20 MB photo input, 10 MB video
 *
 * @param {object}  admin          - Supabase admin client
 * @param {object}  callerProfile  - Caller's profile
 * @param {boolean} inCollective   - True when document belongs to a collective workspace
 * @param {object|null} ownerProfile - Collective owner's profile; required when inCollective=true
 * @returns {{ maxPhotosPerSection, maxPhotosPerDocument, maxVideos, maxPhotoInputMB, maxVideoSizeMB }}
 */
export async function getMediaLimits(admin, callerProfile, inCollective, ownerProfile) {
  if (callerProfile?.role === 'superadmin') {
    return { maxPhotosPerSection: Infinity, maxPhotosPerDocument: Infinity, maxVideos: Infinity, maxPhotoInputMB: Infinity, maxVideoSizeMB: Infinity };
  }
  const effectiveProfile = (inCollective && ownerProfile) ? ownerProfile : callerProfile;
  const tier = getEffectiveTier(effectiveProfile ?? {});

  if (tier === 'free') {
    return { maxPhotosPerSection: 0, maxPhotosPerDocument: 0, maxVideos: 0, maxPhotoInputMB: 0, maxVideoSizeMB: 0 };
  }

  const { data: configs } = await admin.from('pricing_config')
    .select('key, value')
    .in('key', [
      'basic_max_photos_per_section', 'basic_max_photos_per_document',
      'premium_max_photos_per_section', 'premium_max_photos_per_document',
      'premium_max_videos', 'basic_photo_size_mb', 'premium_video_size_mb',
    ]);
  const cfg = Object.fromEntries((configs || []).map(r => [r.key, Number(r.value)]));

  if (tier === 'premium') {
    return {
      maxPhotosPerSection:  cfg.premium_max_photos_per_section  ?? 25,
      maxPhotosPerDocument: cfg.premium_max_photos_per_document ?? 100,
      maxVideos:            cfg.premium_max_videos              ?? 5,
      maxPhotoInputMB:      cfg.basic_photo_size_mb             ?? 20,
      maxVideoSizeMB:       cfg.premium_video_size_mb           ?? 10,
    };
  }

  // basic tier
  return {
    maxPhotosPerSection:  cfg.basic_max_photos_per_section  ?? 10,
    maxPhotosPerDocument: cfg.basic_max_photos_per_document ?? 20,
    maxVideos:            0,
    maxPhotoInputMB:      cfg.basic_photo_size_mb           ?? 20,
    maxVideoSizeMB:       0,
  };
}

export async function checkPersonalLimit(admin, userId, table, configKey) {
  const [countRes, configRes] = await Promise.all([
    admin.from(table)
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId)
      .is('collective_id', null)
      .is('deleted_at', null)
      .is('locked_reason', null),
    admin.from('pricing_config').select('value').eq('key', configKey).single(),
  ]);
  const count = countRes.count ?? 0;
  const limit = Number(configRes.data?.value ?? 5);
  return { allowed: count < limit, count, limit };
}
