import { createAdminClient } from '@/lib/supabase/admin';
import { getClientIp } from '@/lib/rateLimit';
import { globalRateLimit } from '@/lib/rateLimitGlobal';

/**
 * Diary entries behind a public share token, rate limited per visitor.
 * Used by the public page and the API route, so both see the visitor's own IP.
 * @param {string} tokenValue
 * @param {{ headers: Headers }} request
 * @returns {Promise<{ data: object } | { error: string, status: number }>}
 */
export async function resolveDiaryShare(tokenValue, request) {
  const { allowed } = await globalRateLimit(`diary-share:${getClientIp(request)}`, { limit: 10, windowSec: 60 });
  if (!allowed) return { error: 'Too many requests', status: 429 };
  if (!tokenValue) return { error: 'Missing token', status: 400 };

  const admin = createAdminClient();

  const now = new Date().toISOString();
  const { data: tokenRow } = await admin
    .from('diary_share_tokens')
    .select('id, project_id, label, expires_at')
    .eq('token', tokenValue)
    .single();

  if (!tokenRow) return { error: 'invalid_token', status: 404 };
  if (tokenRow.expires_at && tokenRow.expires_at < now) return { error: 'expired_token', status: 410 };

  const { project_id } = tokenRow;

  const { data: project } = await admin.from('projects').select('id, name, description').eq('id', project_id).is('deleted_at', null).single();
  if (!project) return { error: 'invalid_token', status: 404 };

  const { data: entries } = await admin
    .from('diary_entries')
    .select('id, title, body, work_type, client_note, entry_date, created_at, created_by')
    .eq('project_id', project_id)
    .is('deleted_at', null)
    .eq('is_public', true) // private entries never leave the team, link or not
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false });

  const entryIds = (entries || []).map(e => e.id);
  let photos = [];
  if (entryIds.length > 0) {
    const { data: p } = await admin
      .from('diary_photos')
      .select('id, entry_id, drive_view_url, thumbnail_url, mime_type')
      .in('entry_id', entryIds)
      .order('created_at');
    photos = p || [];
  }

  // Fetch author names — only display_name, no sensitive data
  const creatorIds = [...new Set((entries || []).map(e => e.created_by).filter(Boolean))];
  let authorMap = {};
  if (creatorIds.length > 0) {
    const { data: authors } = await admin.from('profiles').select('id, display_name').in('id', creatorIds);
    for (const a of (authors || [])) authorMap[a.id] = a.display_name;
  }

  const entriesWithPhotos = (entries || []).map(e => ({
    id: e.id,
    title: e.title,
    body: e.body,
    work_type: e.work_type,
    client_note: e.client_note,
    entry_date: e.entry_date,
    created_at: e.created_at,
    author_name: authorMap[e.created_by] || null,
    photos: photos.filter(p => p.entry_id === e.id),
  }));

  return {
    data: {
      project: { name: project.name, description: project.description },
      entries: entriesWithPhotos,
      token_label: tokenRow.label,
    },
  };
}
