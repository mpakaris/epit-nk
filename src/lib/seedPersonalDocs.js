/**
 * Makes sure the user's personal workspace holds 1 survey, 1 quote and 1 project with
 * is_seed=true. These are the only documents a Free user can edit.
 * Idempotent: each table is checked for a live personal seed and only what is missing is
 * inserted. Superadmins are skipped. Never call this while the superadmin views a user.
 *
 * Called from /api/entity/data and by applyDowngradeLock (before anything gets locked).
 *
 * @returns {{ created: boolean, failed: string[] }}  failed = tables that still have no seed
 */
const TABLES = ['surveys', 'quotes', 'projects'];

export async function seedPersonalDocs(admin, userId) {
  const { data: profile, error: profileErr } = await admin
    .from('profiles').select('role').eq('id', userId).maybeSingle();
  if (profileErr || !profile) return { created: false, failed: [...TABLES] };
  if (profile.role === 'superadmin') return { created: false, failed: [] };

  let created = false;
  const failed = [];

  for (const table of TABLES) {
    const { count, error } = await admin
      .from(table)
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId)
      .is('collective_id', null)
      .is('deleted_at', null)
      .eq('is_seed', true);
    if (error) {
      console.error(`[seedPersonalDocs] ${table} check failed for user ${userId}:`, error.message);
      failed.push(table);
      continue;
    }
    if (count > 0) continue;

    const insertErr = await SEEDERS[table](admin, userId);
    if (!insertErr) { created = true; continue; }
    // 23505: a parallel request seeded this table first (unique index from migration 212)
    if (insertErr.code === '23505') continue;
    console.error(`[seedPersonalDocs] ${table} insert failed for user ${userId}:`, insertErr.message);
    failed.push(table);
  }

  return { created, failed };
}

const base = (userId) => ({ owner_id: userId, collective_id: null, is_seed: true, created_by: userId });

const SEEDERS = {
  async surveys(admin, userId) {
    const { data, error } = await admin
      .from('surveys')
      .insert({ ...base(userId), title: 'Első felmérésem' })
      .select('id').single();
    if (error) return error;
    await admin.from('survey_entries').insert([
      { survey_id: data.id, name: 'Nappali',  sort_order: 0 },
      { survey_id: data.id, name: 'Hálószoba', sort_order: 1 },
    ]);
    return null;
  },

  async quotes(admin, userId) {
    const { data, error } = await admin
      .from('quotes')
      .insert({ ...base(userId), title: 'Első ajánlatom', status: 'draft' })
      .select('id').single();
    if (error) return error;
    const { data: sec } = await admin.from('quote_sections')
      .insert({ quote_id: data.id, name: 'Munkadíj', sort_order: 0 }).select('id').single();
    if (sec?.id) {
      await admin.from('quote_entries').insert(
        { quote_id: data.id, section_id: sec.id, work_description: 'Villanyszerelés', entry_type: 'labour', quantity: 8, unit: 'óra', unit_price: 6500 }
      );
    }
    return null;
  },

  async projects(admin, userId) {
    const { error } = await admin
      .from('projects')
      .insert({ ...base(userId), name: 'Első projektem' });
    return error || null;
  },
};
