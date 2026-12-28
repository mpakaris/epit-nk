// The stored files of a user's personal documents. Collected before the rows go, deleted after.
import { r2PublicUrl } from '@/lib/r2';
import { deleteFileIfUnused } from '@/lib/mediaUsage';

async function column(query, name) {
  const { data, error } = await query;
  if (error) throw new Error(`The account was not deleted: ${error.message}`);
  return (data || []).map(row => row[name]).filter(Boolean);
}

export async function collectAccountFiles(admin, userId, { projectIds, quoteIds, surveyIds }) {
  const keys = [];
  const invoicePaths = []; // also in Supabase Storage
  const add = async (query, name) => keys.push(...await column(query, name));

  if (surveyIds.length) await add(admin.from('survey_media').select('drive_file_id').in('survey_id', surveyIds), 'drive_file_id');
  const documentIds = [...projectIds, ...quoteIds, ...surveyIds];
  if (documentIds.length) await add(admin.from('media_items').select('r2_key').in('document_id', documentIds), 'r2_key');

  if (projectIds.length) {
    const entries = await column(admin.from('diary_entries').select('id').in('project_id', projectIds), 'id');
    if (entries.length) await add(admin.from('diary_photos').select('drive_file_id').in('entry_id', entries), 'drive_file_id');
    const items = await column(admin.from('payment_plan_items').select('id').in('project_id', projectIds), 'id');
    if (items.length) await add(admin.from('payment_item_files').select('storage_path').in('item_id', items), 'storage_path');
    invoicePaths.push(...await column(admin.from('invoices').select('storage_path').in('project_id', projectIds), 'storage_path'));
    const invoices = await column(admin.from('invoices').select('id').in('project_id', projectIds), 'id');
    if (invoices.length) invoicePaths.push(...await column(admin.from('invoice_media').select('storage_path').in('invoice_id', invoices), 'storage_path'));
    keys.push(...invoicePaths);
  }

  const base = r2PublicUrl('');
  const fromUrl = url => (url?.startsWith(base) ? url.slice(base.length) : null);
  if (quoteIds.length) {
    const { data } = await admin.from('quotes').select('terms_attachments, custom_terms_pdf_url').in('id', quoteIds);
    for (const q of data || []) keys.push(...(q.terms_attachments || []).map(a => a.r2_key), fromUrl(q.custom_terms_pdf_url));
  }
  const { data: profile } = await admin.from('profiles').select('terms_pdf_url').eq('id', userId).maybeSingle();
  keys.push(fromUrl(profile?.terms_pdf_url));

  await add(admin.from('uploaded_quotes').select('r2_key').eq('owner_id', userId), 'r2_key');

  const sites = await column(admin.from('user_websites').select('id').eq('user_id', userId), 'id');
  if (sites.length) {
    const contents = await column(admin.from('website_sections').select('content').in('website_id', sites), 'content');
    for (const c of contents) keys.push(c.photo_r2_key, ...(Array.isArray(c.items) ? c.items.map(i => i.r2_key) : []));
  }
  return { keys: [...new Set(keys.filter(Boolean))], invoicePaths: [...new Set(invoicePaths)] };
}

/** A file that another document still points at stays. A failure here never brings the account back. */
export async function removeAccountFiles(admin, { keys, invoicePaths }) {
  await Promise.allSettled(keys.map(key => deleteFileIfUnused(admin, key)));
  if (invoicePaths.length) await admin.storage.from('invoices').remove(invoicePaths).catch(() => {});
}
