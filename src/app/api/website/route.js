import { RESERVED_SLUGS } from '@/lib/reservedSlugs';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkGate } from '@/lib/checkGate';
import { editableWebsiteFields } from '@/lib/websiteTier';
import { listLimitBlock } from '@/lib/listLimits';

const SECTION_ORDER = [
  'hero', 'about', 'services', 'certifications', 'gallery',
  'pricing', 'testimonials', 'faq', 'service_area', 'contact',
];
function buildDefaultSections(websiteId) {
  return SECTION_ORDER.map((type, i) => ({
    website_id: websiteId,
    section_type: type,
    enabled: false,
    content: {},
    order_index: i,
  }));
}

async function getAuthedUser(supabase, admin) {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

export async function GET(request) {
  const supabase = await createClient();
  const user = await getAuthedUser(supabase, null);
  if (!user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const admin = createAdminClient();
  const [websiteRes, profileRes] = await Promise.all([
    admin.from('user_websites').select('*, trade:trades(id, name_hu, slug_prefix)').eq('user_id', user.id).maybeSingle(),
    admin.from('profiles').select('role, is_subscription_premium, subscription_tier, trial_ends_at').eq('id', user.id).single(),
  ]);

  if (!websiteRes.data) return Response.json({ website: null, sections: [] });

  const isPremium = checkGate(profileRes.data, 'website_premium').allowed;
  const website = { ...websiteRes.data, is_premium: isPremium };

  const { data: sections } = await admin
    .from('website_sections')
    .select('*')
    .eq('website_id', website.id)
    .order('order_index');

  return Response.json({ website, sections: sections || [] });
}

// The database holds the rules for an address: unique, and only the characters a link can carry
function slugFailure(error) {
  if (error.code === '23505') return Response.json({ error: 'Ez a link már foglalt' }, { status: 409 });
  if (error.code === '23514') return Response.json({ error: 'A link csak kisbetűt, számot és kötőjelet tartalmazhat, és legalább 3 karakter hosszú.' }, { status: 400 });
  return Response.json({ error: 'A link mentése nem sikerült.' }, { status: 500 });
}

export async function POST(request) {
  const supabase = await createClient();
  const user = await getAuthedUser(supabase, null);
  if (!user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

  const body = await request.json();
  const tooMany = listLimitBlock(body);
  if (tooMany) return tooMany;
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from('user_websites')
    .select('id, slug')
    .eq('user_id', user.id)
    .maybeSingle();

  if (existing) {
    // Update flow
    const { action, sections, slug } = body;
    const websiteFields = editableWebsiteFields(body);

    const { data: profile } = await admin.from('profiles').select('display_name').eq('id', user.id).single();
    const userName = profile?.display_name || user.email;

    if (action === 'publish') {
      await admin.from('user_websites').update({
        status: 'published',
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq('id', existing.id);
      logAudit({ entityId: user.id, userId: user.id, userName, action: 'Website published', targetType: 'website', targetId: existing.id, targetName: existing.slug || existing.id });
    } else if (action === 'unpublish') {
      await admin.from('user_websites').update({
        status: 'draft',
        updated_at: new Date().toISOString(),
      }).eq('id', existing.id);
      logAudit({ entityId: user.id, userId: user.id, userName, action: 'Website unpublished', targetType: 'website', targetId: existing.id, targetName: existing.slug || existing.id });
    } else if (action === 'update_slug' && slug) {
      const cleanSlug = slug.toLowerCase().trim();
      if (cleanSlug.length < 3) {
        return Response.json({ error: 'A link legalább 3 karakter hosszú kell legyen' }, { status: 400 });
      }
      if (RESERVED_SLUGS.has(cleanSlug)) return Response.json({ error: 'Ez a link foglalt' }, { status: 409 });
      const { data: taken } = await admin
        .from('user_websites')
        .select('id')
        .eq('slug', cleanSlug)
        .neq('id', existing.id)
        .maybeSingle();
      if (taken) return Response.json({ error: 'Ez a link már foglalt' }, { status: 409 });
      const { error: slugErr } = await admin.from('user_websites').update({
        slug: cleanSlug,
        updated_at: new Date().toISOString(),
      }).eq('id', existing.id);
      if (slugErr) return slugFailure(slugErr);
      logAudit({ entityId: user.id, userId: user.id, userName, action: 'Website slug changed', targetType: 'website', targetId: existing.id, targetName: cleanSlug, details: { old_slug: existing.slug } });
    } else if (Object.keys(websiteFields).length > 0) {
      await admin.from('user_websites').update({
        ...websiteFields,
        updated_at: new Date().toISOString(),
      }).eq('id', existing.id);
    }

    if (sections?.length) {
      for (const s of sections) {
        await admin.from('website_sections')
          .update({ enabled: s.enabled, content: s.content })
          .eq('website_id', existing.id)
          .eq('section_type', s.section_type);
      }
    }

    const [websiteRefresh, profileRefresh, sectionsRefresh] = await Promise.all([
      admin.from('user_websites').select('*, trade:trades(id, name_hu, slug_prefix)').eq('id', existing.id).single(),
      admin.from('profiles').select('role, is_subscription_premium, subscription_tier, trial_ends_at').eq('id', user.id).single(),
      admin.from('website_sections').select('*').eq('website_id', existing.id).order('order_index'),
    ]);
    const isPremiumPost = checkGate(profileRefresh.data, 'website_premium').allowed;
    return Response.json({ website: { ...websiteRefresh.data, is_premium: isPremiumPost }, sections: sectionsRefresh.data || [] });
  }

  // Create new website
  const { slug, trade_id, locale } = body;
  if (!slug?.trim()) return Response.json({ error: 'Slug kötelező' }, { status: 400 });
  if (RESERVED_SLUGS.has(slug.toLowerCase().trim())) return Response.json({ error: 'Ez a link foglalt' }, { status: 409 });
  const validLocales = ['hu', 'de', 'en'];
  const siteLocale = validLocales.includes(locale) ? locale : 'hu';

  const { data: website, error: createErr } = await admin
    .from('user_websites')
    .insert({ user_id: user.id, slug: slug.toLowerCase().trim(), trade_id: trade_id || null, locale: siteLocale })
    .select('*, trade:trades(id, name_hu, slug_prefix)')
    .single();

  if (createErr) return slugFailure(createErr);

  await admin.from('website_sections').insert(buildDefaultSections(website.id));
  const [sectionsCreate, profileCreate] = await Promise.all([
    admin.from('website_sections').select('*').eq('website_id', website.id).order('order_index'),
    admin.from('profiles').select('role, is_subscription_premium, subscription_tier, trial_ends_at').eq('id', user.id).single(),
  ]);
  const isPremiumCreate = checkGate(profileCreate.data, 'website_premium').allowed;
  return Response.json({ website: { ...website, is_premium: isPremiumCreate }, sections: sectionsCreate.data || [] }, { status: 201 });
}
