/**
 * AI BOM PoC endpoint.
 * Uses GPT-4o to decompose a natural-language construction query into a bill of materials,
 * then searches the pricing DB for each line item (full-text, with vector fallback when available).
 */

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

const BOM_SYSTEM_PROMPT = `Te egy tapasztalt magyar építőipari anyagszakértő vagy.
Kapod a feladatot és visszaadsz egy JSON bill-of-materials listát.

Szabályok:
- Mindig adj meg kb. 10-15% hulladékot a vágási veszteségre
- Felhasználj egységes mértékegységeket: db, fm, m2, m3, zsák, tekercs, vödör
- Sorold fel AZ ÖSSZES szükséges anyagot, beleértve a kiegészítőket is
- Legyél praktikus: milyen méretű kiszerelésben vásárolják ezeket a boltban?
- Ne sorold fel a munkadíjat, csak az anyagokat

Output JSON formátum (CSAK JSON, semmi más):
[{"material":"termék neve magyarul","qty":24,"unit":"db","basis":"számítás leírása"}]`;

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) return Response.json({ error: 'Unauthenticated' }, { status: 401 });

    const admin = createAdminClient();
    const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
    if (profile?.role !== 'superadmin') return Response.json({ error: 'Superadmin only' }, { status: 403 });

    const { query } = await request.json();
    if (!query?.trim()) return Response.json({ error: 'Query required' }, { status: 400 });

    const apiKey = process.env.OPEN_AI_OCR_KEY;
    if (!apiKey) return Response.json({ error: 'OpenAI API key not configured' }, { status: 500 });

    // Step 1: Decompose query into BOM via GPT-4o
    const gptRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: BOM_SYSTEM_PROMPT },
          { role: 'user', content: query },
        ],
        temperature: 0.3,
        response_format: { type: 'json_object' },
      }),
    });

    if (!gptRes.ok) {
      const err = await gptRes.json().catch(() => ({}));
      return Response.json({ error: `GPT error: ${err.error?.message || gptRes.status}` }, { status: 500 });
    }

    const gptJson = await gptRes.json();
    const rawContent = gptJson.choices?.[0]?.message?.content || '[]';

    let items;
    try {
      const parsed = JSON.parse(rawContent);
      // GPT might wrap in { items: [...] } or return bare array
      items = Array.isArray(parsed) ? parsed : (parsed.items || parsed.bom || Object.values(parsed)[0] || []);
    } catch {
      return Response.json({ error: 'Failed to parse GPT response', raw: rawContent }, { status: 500 });
    }

    // Step 2: For each item, search the pricing DB (full-text)
    const enrichedItems = await Promise.all(items.map(async (item) => {
      try {
        const { data: matches } = await admin
          .from('pricing_products')
          .select(`
            id, name, price_brutto, price_netto, price_unit,
            in_stock, image_url, product_url,
            pricing_sources!inner(slug, name)
          `)
          .textSearch('name_search', item.material.split(' ').slice(0, 3).join(' | '), {
            type: 'websearch',
            config: 'simple',
          })
          .eq('in_stock', true)
          .order('price_brutto', { ascending: true })
          .limit(3);

        const matchList = (matches || []).map(m => ({
          product_id: m.id,
          name: m.name,
          source_name: m.pricing_sources?.name || m.pricing_sources?.slug,
          price_brutto: m.price_brutto,
          price_netto: m.price_netto,
          price_unit: m.price_unit,
          in_stock: m.in_stock,
          image_url: m.image_url,
          product_url: m.product_url,
        }));

        // Estimate line total using cheapest match
        const cheapest = matchList[0];
        const lineTotal = cheapest ? cheapest.price_brutto * item.qty : null;

        return { ...item, matches: matchList, line_total: lineTotal };
      } catch {
        return { ...item, matches: [], line_total: null };
      }
    }));

    // Total estimate
    const totalEstimate = enrichedItems.reduce((sum, i) => sum + (i.line_total || 0), 0);

    return Response.json({
      query,
      items: enrichedItems,
      total_estimate: totalEstimate || null,
    });
  } catch (err) {
    console.error('[pricing/bom-poc]', err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}
