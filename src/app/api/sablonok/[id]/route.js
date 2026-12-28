import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkGate } from '@/lib/checkGate';
import { logAudit } from '@/lib/audit';
import { listLimitBlock } from '@/lib/listLimits';
import { templateLimitBlock } from '@/lib/templateLimit';
import { LINE_ERROR, linesAreNamed, replaceTemplateLines } from '@/lib/templateLines';

async function getAuth() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function PATCH(request, { params }) {
  const { user } = await getAuth();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const admin = createAdminClient();

  const { data: profile } = await admin.from('profiles')
    .select('role, display_name, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id).single();

  // Basic+ required to edit any user template (Free tier is read-only)
  const editGate = checkGate(profile, 'templates_own');
  if (!editGate.allowed)
    return Response.json({ error: editGate.error, upgrade_required: editGate.upgradeTarget }, { status: 403 });

  const { data: tmpl } = await admin.from('templates')
    .select('id, owner_id, is_platform, source').eq('id', id).single();

  if (!tmpl || tmpl.is_platform || tmpl.owner_id !== user.id)
    return Response.json({ error: 'Nem található vagy nincs jogosultságod.' }, { status: 404 });

  const body = await request.json();
  const { name, trade, description, section_names, entries = [], source } = body;
  const tooMany = listLimitBlock(body);
  if (tooMany) return tooMany;
  if (!name?.trim())
    return Response.json({ error: 'A sablon neve kötelező.' }, { status: 400 });
  if (!linesAreNamed(entries))
    return Response.json({ error: LINE_ERROR }, { status: 400 });

  const updateFields = {
    name: name.trim(),
    trade: (trade || 'általános').trim(),
    description: description?.trim() || null,
    section_names: section_names ?? null,
  };
  if (source === 'manual') updateFields.source = 'manual';

  // Approving an AI suggestion makes it an own template, so it counts
  const approving = source === 'manual' && tmpl.source === 'ai_generated';
  if (approving) {
    const atLimit = await templateLimitBlock(admin, profile, user.id);
    if (atLimit) return atLimit;
  }

  const { error: updErr } = await admin.from('templates').update(updateFields).eq('id', id);

  if (updErr) {
    logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
      action: 'Template update failed', targetType: 'template', targetId: id, details: { error: updErr.message } });
    return Response.json({ error: updErr.message }, { status: 400 });
  }

  if (approving) {
    const overLimit = await templateLimitBlock(admin, profile, user.id, { written: true });
    if (overLimit) {
      await admin.from('templates').update({ source: 'ai_generated' }).eq('id', id);
      return overLimit;
    }
  }

  const lineError = await replaceTemplateLines(admin, id, entries);
  if (lineError) {
    logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
      action: 'Template update failed', targetType: 'template', targetId: id, details: { error: lineError.message } });
    return Response.json({ error: 'A tételek mentése nem sikerült.' }, { status: 500 });
  }

  const { data: full } = await admin.from('templates')
    .select('id, trade, name, description, section_names, sort_order, template_entries(id, sort_order, name, entry_type, unit, qty_formula, qty_rate, suggested_price_huf, section, pricing_product_id, pricing_product_name)')
    .eq('id', id).single();

  logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
    action: 'Template updated', targetType: 'template', targetId: id, targetName: name.trim() });

  return Response.json({ template: full });
}

export async function DELETE(request, { params }) {
  const { user } = await getAuth();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const admin = createAdminClient();

  const { data: profile } = await admin.from('profiles')
    .select('display_name').eq('id', user.id).single();

  const { data: tmpl } = await admin.from('templates')
    .select('id, owner_id, is_platform, name').eq('id', id).single();

  if (!tmpl || tmpl.is_platform || tmpl.owner_id !== user.id)
    return Response.json({ error: 'Nem található vagy nincs jogosultságod.' }, { status: 404 });

  await admin.from('template_entries').delete().eq('template_id', id);
  await admin.from('templates').delete().eq('id', id);

  logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
    action: 'Template deleted', targetType: 'template', targetId: id, targetName: tmpl.name });

  return Response.json({ ok: true });
}
