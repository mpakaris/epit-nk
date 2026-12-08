/**
 * Seeds 1 survey, 1 quote, 1 project (all is_seed=true) into a collective workspace.
 * Idempotent — skips if seed docs already exist for this collective.
 */
export async function seedCollectiveDocs(admin, userId, collectiveId) {
  const { count } = await admin
    .from('surveys')
    .select('id', { count: 'exact', head: true })
    .eq('collective_id', collectiveId)
    .eq('is_seed', true);
  if (count > 0) return;

  const { data: survey } = await admin
    .from('surveys')
    .insert({ owner_id: userId, collective_id: collectiveId, title: 'Első közös felmérés', is_seed: true, created_by: userId })
    .select('id').single();
  if (survey?.id) {
    await admin.from('survey_entries').insert([
      { survey_id: survey.id, name: 'Nappali', sort_order: 0 },
      { survey_id: survey.id, name: 'Konyha',  sort_order: 1 },
    ]);
  }

  const { data: quote } = await admin
    .from('quotes')
    .insert({ owner_id: userId, collective_id: collectiveId, title: 'Első közös ajánlat', status: 'draft', is_seed: true, created_by: userId })
    .select('id').single();
  if (quote?.id) {
    const { data: sec1 } = await admin.from('quote_sections')
      .insert({ quote_id: quote.id, name: 'Anyagok', sort_order: 0 }).select('id').single();
    if (sec1?.id) {
      await admin.from('quote_entries').insert([
        { quote_id: quote.id, section_id: sec1.id, work_description: 'Villanyszerelési anyagok', entry_type: 'material', quantity: 1, unit: 'tétel', unit_price: 25000 },
        { quote_id: quote.id, section_id: sec1.id, work_description: 'Festék és alapozó',       entry_type: 'material', quantity: 2, unit: 'vödör', unit_price: 8500  },
      ]);
    }
    const { data: sec2 } = await admin.from('quote_sections')
      .insert({ quote_id: quote.id, name: 'Munkadíj', sort_order: 1 }).select('id').single();
    if (sec2?.id) {
      await admin.from('quote_entries').insert(
        { quote_id: quote.id, section_id: sec2.id, work_description: 'Bontás és előkészítés', entry_type: 'labour', quantity: 8, unit: 'óra', unit_price: 6500 }
      );
    }
  }

  await admin.from('projects')
    .insert({ owner_id: userId, collective_id: collectiveId, name: 'Első közös projekt', is_seed: true, created_by: userId });
}
