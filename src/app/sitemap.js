import { createAdminClient } from '@/lib/supabase/admin';
import { SITE_URL } from '@/lib/seo';

export const revalidate = 3600;

// The landing page, the legal pages and every published contractor page
export default async function sitemap() {
  const fixed = ['/', '/about', '/impressum', '/aszf', '/adatkezeles'].map(path => ({ url: `${SITE_URL}${path}` }));
  const { data, error } = await createAdminClient()
    .from('user_websites').select('slug, updated_at').eq('status', 'published').limit(10000);
  if (error) throw new Error(`sitemap: ${error.message}`); // an empty list would drop the pages from search
  return [...fixed, ...(data || []).map(w => ({ url: `${SITE_URL}/pro/${encodeURIComponent(w.slug)}`, lastModified: w.updated_at || undefined }))];
}
