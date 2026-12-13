import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getEffectiveTier } from '@/lib/featureGates';
import { checkGate } from '@/lib/checkGate';
import { logAudit } from '@/lib/audit';

const TEMPLATE_LIMIT  = 5; // per bucket (duplicated / own)

function resolveTemplates(templates, locale) {
  return (templates || []).map(tmpl => ({
    ...tmpl,
    trade_key:   tmpl.trade,
    trade:       tmpl.trade_i18n?.[locale]       || tmpl.trade,
    name:        tmpl.name_i18n?.[locale]        || tmpl.name,
    description: tmpl.description_i18n?.[locale] || (locale === 'hu' ? tmpl.description : null),
    template_entries: (tmpl.template_entries || []).map(e => ({
      ...e,
      name: e.name_i18n?.[locale] || e.name,
    })),
  }));
}

// Compute which user templates are locked based on tier limits.
// Templates are sorted ASC before calling so the oldest ones stay unlocked.
function applyLocks(templates, tier) {
  if (tier === 'premium') return templates.map(t => ({ ...t, locked: false }));

  // Split by bucket
  const duplicated = templates.filter(t => t.source === 'duplicated');
  const own        = templates.filter(t => t.source === 'manual');
  // ai_generated (pending suggestions) are never locked

  return templates.map(t => {
    if (t.source === 'ai_generated') return { ...t, locked: false };
    // Free tier: all templates are read-only (copies are "saved for later" until upgrade)
    if (tier === 'free') return { ...t, locked: true };
    if (t.source === 'duplicated') {
      return { ...t, locked: duplicated.indexOf(t) >= TEMPLATE_LIMIT };
    }
    if (t.source === 'manual') {
      return { ...t, locked: own.indexOf(t) >= TEMPLATE_LIMIT };
    }
    return { ...t, locked: false };
  });
}

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('active_collective_id, locale, is_subscription_premium, subscription_tier, trial_ends_at, ai_templates_generated')
    .eq('id', user.id).single();

  const locale = profile?.locale || 'hu';
  const tier   = getEffectiveTier(profile);

  const ENTRY_FIELDS    = 'id, sort_order, name, name_i18n, entry_type, unit, qty_formula, qty_rate, suggested_price_huf, section, pricing_product_id, pricing_product_name';
  const TEMPLATE_FIELDS = `id, trade, trade_i18n, name, name_i18n, description, description_i18n, section_names, sort_order, source, is_general, quote_count, created_at, template_entries(${ENTRY_FIELDS})`;

  const { data: platform } = await admin.from('templates')
    .select(TEMPLATE_FIELDS)
    .eq('is_platform', true)
    .order('sort_order');

  // All tiers can have user templates (Free gets duplicated copies, Basic gets own too)
  const { data: rawUserTemplates } = await admin.from('templates')
    .select(TEMPLATE_FIELDS)
    .eq('is_platform', false)
    .eq('owner_id', user.id)
    .order('created_at', { ascending: true }); // ASC so oldest stay unlocked on downgrade

  const userTemplates = applyLocks(rawUserTemplates || [], tier);

  return Response.json({
    platform:               resolveTemplates(platform, locale),
    user:                   resolveTemplates(userTemplates, locale),
    ai_templates_generated: profile?.ai_templates_generated ?? false,
  });
}

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('display_name, active_collective_id, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id).single();

  const tier = getEffectiveTier(profile);
  const body = await request.json();
  const { trade, name, description, section_names, entries = [], source: reqSource } = body;

  // Determine effective source
  const source = reqSource === 'duplicated' ? 'duplicated' : 'manual';

  // Gate check: duplicating requires Free+, creating own requires Basic+
  const gateKey = source === 'duplicated' ? 'templates_duplicate' : 'templates_own';
  const gate = checkGate(profile, gateKey);
  if (!gate.allowed) {
    logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
      action: 'Template creation denied', targetType: 'template', details: { gate: gateKey, tier } });
    return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
  }

  // Count check for limited tiers
  if (tier !== 'premium') {
    const { count } = await admin.from('templates')
      .select('id', { count: 'exact', head: true })
      .eq('is_platform', false)
      .eq('owner_id', user.id)
      .eq('source', source);
    if ((count ?? 0) >= TEMPLATE_LIMIT) {
      return Response.json({
        error: 'Elérted a sablonlimitet. Válts Prémiumra a korlátlan sablonokért.',
        upgrade_required: 'premium',
        limit_reached: true,
      }, { status: 403 });
    }
  }

  if (!trade?.trim() || !name?.trim())
    return Response.json({ error: 'A szakma és a sablon neve kötelező.' }, { status: 400 });

  const { data: tmpl, error: tmplErr } = await admin.from('templates').insert([{
    owner_id:      user.id,
    collective_id: profile.active_collective_id || null,
    trade:         trade.trim(),
    name:          name.trim(),
    description:   description?.trim() || null,
    section_names: section_names ?? null,
    is_platform:   false,
    source,
  }]).select().single();

  if (tmplErr) {
    logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
      action: 'Template creation failed', targetType: 'template', details: { error: tmplErr.message } });
    return Response.json({ error: tmplErr.message }, { status: 400 });
  }

  if (entries.length > 0) {
    const rows = entries.map((e, i) => ({
      template_id:         tmpl.id,
      sort_order:          i + 1,
      name:                e.name,
      entry_type:          e.entry_type === 'labor' ? 'labour' : (e.entry_type || 'other'),
      unit:                e.unit,
      qty_formula:         e.qty_formula || 'fixed',
      qty_rate:            e.qty_rate ?? 1,
      suggested_price_huf: e.suggested_price_huf ?? null,
      section:             e.section || 'fo_munka',
      pricing_product_id:  e.pricing_product_id ?? null,
      pricing_product_name: e.pricing_product_name ?? null,
    }));
    await admin.from('template_entries').insert(rows);
  }

  const FULL_FIELDS = `id, trade, name, description, section_names, sort_order, source, template_entries(id, sort_order, name, entry_type, unit, qty_formula, qty_rate, suggested_price_huf, section, pricing_product_id, pricing_product_name)`;
  const { data: full } = await admin.from('templates').select(FULL_FIELDS).eq('id', tmpl.id).single();

  logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
    action: 'Template created', targetType: 'template', targetId: tmpl.id, targetName: tmpl.name,
    details: { source, tier } });

  return Response.json({ template: full }, { status: 201 });
}
