import { LINE_ERROR, linesAreNamed, templateRows } from '@/lib/templateLines';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getEffectiveTier } from '@/lib/featureGates';
import { checkGate } from '@/lib/checkGate';
import { logAudit } from '@/lib/audit';
import { listLimitBlock } from '@/lib/listLimits';
import { templateLimitBlock } from '@/lib/templateLimit';
import { workOnly } from '@/lib/labourPrompt';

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

// Free: own templates are read-only ("saved for later" until upgrade).
// Pending AI suggestions are never locked.
function applyLocks(templates, tier) {
  return templates.map(t => ({ ...t, locked: tier === 'free' && t.source !== 'ai_generated' }));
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

  // All tiers can have user templates (Free keeps earlier ones read-only)
  const { data: rawUserTemplates } = await admin.from('templates')
    .select(TEMPLATE_FIELDS)
    .eq('is_platform', false)
    .eq('owner_id', user.id)
    .order('created_at', { ascending: true });

  const userTemplates = applyLocks(rawUserTemplates || [], tier);

  return Response.json({
    // Default templates are labour only, in the pickers and in the copies made from them
    platform:               resolveTemplates(platform, locale).map(t => ({ ...t, template_entries: workOnly(t.template_entries) })),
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
    .select('role, display_name, active_collective_id, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id).single();

  const tier = getEffectiveTier(profile);
  const body = await request.json();
  const { trade, name, description, section_names, entries = [], source: reqSource } = body;
  const tooMany = listLimitBlock(body);
  if (tooMany) return tooMany;

  // Determine effective source
  const source = reqSource === 'duplicated' ? 'duplicated' : 'manual';

  // Gate check: duplicating and creating own templates require Basic+
  const gateKey = source === 'duplicated' ? 'templates_duplicate' : 'templates_own';
  const gate = checkGate(profile, gateKey);
  if (!gate.allowed) {
    logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
      action: 'Template creation denied', targetType: 'template', details: { gate: gateKey, tier } });
    return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });
  }

  if (!trade?.trim() || !name?.trim())
    return Response.json({ error: 'A szakma és a sablon neve kötelező.' }, { status: 400 });
  if (!linesAreNamed(entries))
    return Response.json({ error: LINE_ERROR }, { status: 400 });

  const atLimit = await templateLimitBlock(admin, profile, user.id);
  if (atLimit) return atLimit;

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

  const overLimit = await templateLimitBlock(admin, profile, user.id, { written: true });
  if (overLimit) {
    await admin.from('templates').delete().eq('id', tmpl.id);
    return overLimit;
  }

  if (entries.length > 0) {
    const { error: lineError } = await admin.from('template_entries').insert(templateRows(tmpl.id, entries));
    if (lineError) {
      await admin.from('templates').delete().eq('id', tmpl.id);
      logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
        action: 'Template creation failed', targetType: 'template', details: { error: lineError.message } });
      return Response.json({ error: 'A tételek mentése nem sikerült.' }, { status: 500 });
    }
  }

  const FULL_FIELDS = `id, trade, name, description, section_names, sort_order, source, template_entries(id, sort_order, name, entry_type, unit, qty_formula, qty_rate, suggested_price_huf, section, pricing_product_id, pricing_product_name)`;
  const { data: full } = await admin.from('templates').select(FULL_FIELDS).eq('id', tmpl.id).single();

  logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
    action: 'Template created', targetType: 'template', targetId: tmpl.id, targetName: tmpl.name,
    details: { source, tier } });

  return Response.json({ template: full }, { status: 201 });
}
