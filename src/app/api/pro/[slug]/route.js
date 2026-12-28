import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkGate } from '@/lib/checkGate';
import { freeWebsiteView } from '@/lib/websiteTier';


// Adds the reviews the owner published. They live in their own table, so editing the website cannot erase them.
async function withReviews(admin, website, sections) {
  const { data: reviews } = await admin.from('client_reviews')
    .select('rating, review_text, display_name')
    .eq('owner_id', website.user_id).eq('status', 'published').is('deleted_at', null)
    .order('submitted_at', { ascending: false }).limit(12);
  if (!reviews?.length) return sections;
  const items = reviews.map(r => ({ text: r.review_text, name: r.display_name, rating: r.rating }));

  if (sections.some(s => s.section_type === 'testimonials'))
    return sections.map(s => (s.section_type === 'testimonials'
      ? { ...s, content: { ...s.content, items: [...items, ...(s.content?.items || [])] } }
      : s));

  // Switched off by the owner: leave it off
  const { data: off } = await admin.from('website_sections').select('section_type')
    .eq('website_id', website.id).eq('section_type', 'testimonials').eq('enabled', false).limit(1);
  if (off?.length) return sections;

  const section = { section_type: 'testimonials', enabled: true, content: { items } };
  const contact = sections.findIndex(s => s.section_type === 'contact');
  return contact < 0 ? [...sections, section] : [...sections.slice(0, contact), section, ...sections.slice(contact)];
}

export async function GET(request, { params }) {
  const { slug } = await params;
  const { searchParams } = new URL(request.url);
  const isPreview = searchParams.get('preview') === '1';

  const admin = createAdminClient();

  // Select without is_premium — column may not exist until migration 041 is applied
  let query = admin
    .from('user_websites')
    .select('id, slug, status, user_id, theme, published_at, trade:trades(name_hu)')
    .eq('slug', slug);

  if (!isPreview) {
    query = query.eq('status', 'published');
  }

  const { data: website } = await query.maybeSingle();
  if (!website) return Response.json({ error: 'Nem található' }, { status: 404 });

  if (isPreview) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
    const isSA = profile?.role === 'superadmin';
    if (!isSA && user.id !== website.user_id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  // Premium follows the owner's plan, not a stored flag
  const { data: owner } = await admin.from('profiles')
    .select('display_name, role, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', website.user_id).maybeSingle();
  const isPremium = checkGate(owner, 'website_premium').allowed;

  let sectionsQuery = admin
    .from('website_sections')
    .select('section_type, enabled, content, order_index')
    .eq('website_id', website.id)
    .eq('enabled', true)
    .order('order_index');

  const sectionsRes = await sectionsQuery;

  // Reviews are part of the testimonials section, which only premium sites show.
  // The owner's preview shows everything.
  let theme = website.theme;
  let sections = sectionsRes.data || [];
  if (isPreview || isPremium) sections = await withReviews(admin, website, sections);
  else ({ theme, sections } = freeWebsiteView(theme, sections));
  // The contact form is always there; switched off, the section carries none of the owner's details
  if (!sections.some(x => x.section_type === 'contact')) sections = [...sections, { section_type: 'contact', enabled: true, content: {} }];

  return Response.json({
    website: { ...website, theme, is_premium: isPremium, owner_name: owner?.display_name },
    sections,
  });
}
