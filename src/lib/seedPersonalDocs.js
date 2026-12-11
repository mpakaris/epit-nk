/**
 * Seeds 1 survey, 1 quote, 1 project (all is_seed=true) into a user's personal workspace.
 * Idempotent — skips if any personal seed doc already exists.
 * Returns true if docs were created, false if they already existed.
 *
 * Called lazily from /api/entity/data the first time a personal workspace has zero docs.
 * This handles:
 *   - Invited users (bypass the normal locale-onboarding flow)
 *   - Google OAuth registrations
 *   - Any user where the handle_new_user trigger ran but seed docs weren't created
 */
export async function seedPersonalDocs(admin, userId) {
  const { count } = await admin
    .from('surveys')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', userId)
    .is('collective_id', null)
    .eq('is_seed', true);
  if (count > 0) return false;

  const { data: survey } = await admin
    .from('surveys')
    .insert({ owner_id: userId, collective_id: null, title: 'Első felmérésem', is_seed: true, created_by: userId })
    .select('id').single();
  if (survey?.id) {
    await admin.from('survey_entries').insert([
      { survey_id: survey.id, name: 'Nappali',  sort_order: 0 },
      { survey_id: survey.id, name: 'Hálószoba', sort_order: 1 },
    ]);
  }

  const { data: quote } = await admin
    .from('quotes')
    .insert({ owner_id: userId, collective_id: null, title: 'Első ajánlatom', status: 'draft', is_seed: true, created_by: userId })
    .select('id').single();
  if (quote?.id) {
    const { data: sec } = await admin.from('quote_sections')
      .insert({ quote_id: quote.id, name: 'Munkadíj', sort_order: 0 }).select('id').single();
    if (sec?.id) {
      await admin.from('quote_entries').insert(
        { quote_id: quote.id, section_id: sec.id, work_description: 'Villanyszerelés', entry_type: 'labour', quantity: 8, unit: 'óra', unit_price: 6500 }
      );
    }
  }

  await admin.from('projects')
    .insert({ owner_id: userId, collective_id: null, name: 'Első projektem', is_seed: true, created_by: userId });

  return true;
}
