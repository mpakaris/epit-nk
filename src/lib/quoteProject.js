// What an offer and the project made from it share: the link between them and the rooms.

export async function liveProject(admin, projectId) {
  if (!projectId) return null;
  const { data } = await admin.from('projects').select('*').eq('id', projectId).is('deleted_at', null).maybeSingle();
  return data;
}

/**
 * Marks the offer accepted and points it at the project, but only if it still points where it did
 * when it was read. A double tap therefore leaves one project. Returns { linked, error }.
 */
export async function linkQuoteToProject(admin, quote, projectId) {
  const update = admin.from('quotes').update({ status: 'accepted', project_id: projectId })
    .eq('id', quote.id).is('deleted_at', null);
  const { data, error } = await (quote.project_id ? update.eq('project_id', quote.project_id) : update.is('project_id', null)).select('id');
  return { linked: !!data?.length, error };
}

// Copies the offer's sections to project rooms, skipping those already there. Returns { rooms, total, error }.
export async function copyQuoteRooms(admin, projectId, quoteId) {
  const [{ data: sections }, { data: entries }, { data: existing }] = await Promise.all([
    admin.from('quote_sections').select('*').eq('quote_id', quoteId).order('sort_order').order('created_at'),
    admin.from('quote_entries').select('section_id, amount_huf').eq('quote_id', quoteId),
    admin.from('project_rooms').select('source_section_id').eq('project_id', projectId),
  ]);

  const amount = {};
  for (const e of entries || []) amount[e.section_id] = (amount[e.section_id] || 0) + Number(e.amount_huf || 0);
  const copied = new Set((existing || []).map(r => r.source_section_id));

  const rows = (sections || []).filter(s => !copied.has(s.id)).map((s, i) => ({
    project_id:        projectId,
    name:              s.name,
    size_m2:           s.size_m2 || null,
    description:       s.description || null,
    work_types:        [],
    quoted_amount_net: amount[s.id] || null,
    sort_order:        s.sort_order ?? i,
    source_section_id: s.id,
    start_date:        s.start_date || null,
    end_date:          s.end_date || null,
  }));
  const total = sections?.length || 0;
  if (!rows.length) return { rooms: [], total };

  const { data, error } = await admin.from('project_rooms').insert(rows).select();
  return { rooms: data || [], total, error };
}

// New work on a card the user had closed brings it back. Without migration 217 this does nothing.
export async function reopenJob(admin, jobId) {
  if (!jobId) return;
  await admin.from('jobs').update({ closed_at: null }).eq('id', jobId);
}
