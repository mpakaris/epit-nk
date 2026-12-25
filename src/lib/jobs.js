import { checkSurveyAccess } from '@/lib/surveyAccess';

/**
 * Checks what a new survey, quote or project is being attached to.
 * Returns { fields } to spread into the insert, or { blocked } as the response to send.
 * Without a jobId the database assigns the job itself (migration 216).
 */
export async function jobLink(admin, { jobId, surveyId, userId, collectiveId, table, isSuperAdmin = false }) {
  const fail = (error, status) => ({ blocked: Response.json({ error }, { status }) });
  const workspace = collectiveId || null;

  if (surveyId) {
    const { data: survey } = await admin.from('surveys').select('*')
      .eq('id', surveyId).is('deleted_at', null).maybeSingle();
    // Linking to a collective document shares the survey with the collective, so reading it is not enough there
    const access = survey && await checkSurveyAccess(admin, survey, userId);
    const manages = access && (access.isOwner || access.memberRole === 'owner' || access.memberRole === 'admin');
    const sameSpace = survey && ((survey.collective_id || null) === workspace
      || (!survey.collective_id && survey.owner_id === userId));
    const linkable = access?.allowed && (!workspace || (manages && sameSpace));
    if (!isSuperAdmin && !linkable) return fail('A felmérés nem található.', 404);
  }

  if (!jobId) return { fields: {} };

  // The job must belong to the workspace the document is created in (the caller's role there is already checked)
  const { data: job } = await admin.from('jobs').select('id, owner_id, collective_id')
    .eq('id', jobId).is('deleted_at', null).maybeSingle();
  if (!job || (job.collective_id || null) !== workspace || (!workspace && job.owner_id !== userId))
    return fail('A projekt nem található.', 404);

  // One document of each type per job (also stops a double tap)
  const { data: existing, error } = await admin.from(table)
    .select('id').eq('job_id', job.id).is('deleted_at', null).limit(1);
  if (error) return fail(error.message, 500);
  if (existing?.length) return fail('Ebben a projektben már van ilyen dokumentum.', 409);

  return { fields: { job_id: job.id } };
}
