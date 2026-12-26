import { getEffectiveTier } from '@/lib/featureGates';
import { BASIC_OWN_TEMPLATES } from '@/lib/templateAccess';

async function countOwn(admin, userId) {
  const { count, error } = await admin.from('templates')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', userId).eq('is_platform', false)
    .neq('source', 'ai_generated');
  if (error) throw new Error(error.message);
  return count ?? 0;
}

const limited = profile => profile?.role !== 'superadmin' && getEffectiveTier(profile) === 'basic';

const refusal = () => Response.json({
  error: `Az Alap csomagban legfeljebb ${BASIC_OWN_TEMPLATES} saját sablonod lehet.`,
  limit_reached: true, upgrade_required: 'premium',
}, { status: 403 });

/**
 * 403 when one more own template would pass the Basic limit, otherwise null.
 * `written: true` checks again after the write, so parallel requests cannot pass together;
 * the caller then undoes its write.
 */
export async function templateLimitBlock(admin, profile, userId, { written = false } = {}) {
  if (!limited(profile)) return null;
  const count = await countOwn(admin, userId);
  return count + (written ? 0 : 1) > BASIC_OWN_TEMPLATES ? refusal() : null;
}
