import { isDocOwner } from '@/lib/docAccess';

/**
 * Collectives whose members reach a survey: its own, or for a personal survey (collective_id = NULL)
 * those of the live collective quotes that the survey's owner owns or created. A transfer changes a
 * quote's owner but not its creator. Any other quote naming the survey grants nothing.
 */
async function resolveCollectiveIds(admin, surveyId, survey) {
  if (survey.collective_id) return [survey.collective_id];
  const { data } = await admin
    .from('quotes')
    .select('collective_id, owner_id, created_by')
    .eq('survey_id', surveyId)
    .not('collective_id', 'is', null)
    .is('deleted_at', null);
  const theirs = [survey.owner_id, survey.created_by].filter(Boolean);
  const real = (data || []).filter(q => theirs.includes(q.owner_id) || theirs.includes(q.created_by));
  return [...new Set(real.map(q => q.collective_id))];
}

/**
 * Check whether a user may access a survey.
 *
 * Covers three scenarios:
 *   1. Direct ownership (owner_id / created_by) or shared_with
 *   2. Survey itself belongs to a collective the user is a member of
 *   3. Personal survey linked to a collective quote (post-transfer scenario)
 *
 * @param {object} admin   — Supabase admin client
 * @param {object} survey  — survey row (needs: id, owner_id, created_by, collective_id, shared_with)
 * @param {string} userId
 * @returns {{ allowed: boolean, isOwner: boolean, memberRole: string|null }}
 */
export async function checkSurveyAccess(admin, survey, userId, surveyId) {
  const isOwner  = isDocOwner(survey, userId);
  const isShared = (survey.shared_with || []).includes(userId);
  if (isOwner) return { allowed: true, isOwner, memberRole: null };
  // Being named in shared_with lets one in, but must not hide a collective role
  const none = { allowed: isShared, isOwner: false, memberRole: null };

  // surveyId may be passed explicitly when the survey row was fetched without the id column
  const effectiveSurveyId = surveyId || survey.id;
  const collectiveIds = await resolveCollectiveIds(admin, effectiveSurveyId, survey);
  if (!collectiveIds.length) return none;

  const { data: memberships } = await admin
    .from('collective_members')
    .select('role')
    .in('collective_id', collectiveIds)
    .eq('user_id', userId)
    .eq('status', 'active');

  const roles = (memberships || []).map(m => m.role);
  if (!roles.length) return none;
  const memberRole = roles.includes('owner') ? 'owner' : roles[0];
  return { allowed: true, isOwner: false, memberRole };
}

/**
 * For routes that copy from the survey a document is already linked to.
 * Returns { survey, allowed, manages }; manages is needed before writing back to the survey.
 */
export async function linkedSurveyAccess(admin, surveyId, userId) {
  const { data: survey } = await admin.from('surveys').select('*')
    .eq('id', surveyId).is('deleted_at', null).maybeSingle();
  if (!survey) return { survey: null, allowed: false, manages: false };
  const { allowed, isOwner, memberRole } = await checkSurveyAccess(admin, survey, userId);
  const manages = isOwner || (!!survey.collective_id && (memberRole === 'owner'));
  return { survey, allowed, manages };
}

/** True when no entry is named, or it sits in a survey this user may read. */
export async function mayReferEntry(admin, entryId, userId) {
  if (!entryId) return true;
  const { data: entry } = await admin.from('survey_entries').select('survey_id').eq('id', entryId).maybeSingle();
  return !!entry && (await linkedSurveyAccess(admin, entry.survey_id, userId)).allowed;
}
