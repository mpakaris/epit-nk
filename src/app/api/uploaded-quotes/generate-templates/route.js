import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { openaiChat } from '@/lib/aiService';
import { logAudit } from '@/lib/audit';
import { workOnly } from '@/lib/labourPrompt';
import { checkGate } from '@/lib/checkGate';
import { getEffectiveTier } from '@/lib/featureGates';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';

const MAX_CONTENT_CHARS = 6000; // per quote — keep total prompt manageable

const SYSTEM_PROMPT = `Te egy tapasztalt magyar építőipari szakértő vagy, aki vállalkozók munkastílusát elemzi.

A vállalkozó feltöltötte korábbi ajánlatait. Az elemzésed két típusú sablont kell produkáljon:

## A két célkategória

### 1. Általános sablonok (is_general: true)
Olyan munkafázisok, amelyek SZAKMÁTÓL FÜGGETLENÜL ismétlődnek — több különböző szakmájú ajánlatban egyaránt megjelennek.
Példák: munkaterület-előkészítés, törmelék-elszállítás, nyomáspróba (vízszerelőnél ÉS fűtősnél ÉS gázszerelőnél), dokumentáció, rendszerbejáratás.
- trade mező értéke: "általános"
- Annyi általános sablon lehet, ahány jól elkülönülő általános klaszter van (nem kell mindent egybe erőltetni)
- Minimum 2 különböző szakmájú ajánlatban kell szerepelnie

### 2. Szakma-specifikus sablonok (is_general: false)
Olyan munkafázis-klaszterek, amelyek egy adott szakma tipikus munkamenetét írják le.
Példák: vízszerelő fürdőszoba-kiállás, fűtésszerelő radiátoros rendszer, gázszerelő csőhálózat.
- trade mező: a konkrét szakma neve (pl. "vízszerelő", "fűtésszerelő")
- Minimum 2 különböző ajánlatban kell szerepelnie az adott szakmán belül

---

## Elemzési folyamat

### Lépés 1 – Atomizálás
Vedd ki az összes munkavégzési tételt az összes ajánlatból. Minden tétel = egy konkrét munkaművelet.

### Lépés 2 – Agresszív normalizálás (kulcslépés)
A vállalkozók kézzel írják az ajánlataikat — ugyanazt a munkát teljesen különböző szavakkal fogalmazhatják meg.
A te feladatod, hogy TARTALMILAG azonosítsd az egyező tételeket, ne szó szerint.

Példák arra, ami ugyanaz:
- "Régi csempe leverése" = "Meglévő burkolat bontása" = "Falburkolat eltávolítása"
- "Szilikonozás" = "Szaniter szilikonozás" = "Szilikon tömítés felrakása"
- "Régi radiátor leszedése" = "Meglévő fűtőtest eltávolítása" = "Radiátor bontása"

Ha kétséges, hogy két tétel ugyanaz-e: inkább vond össze, mint hagyd szét.

### Lépés 3 – Legnagyobb közös nevező keresése
A cél NEM az, hogy megtaláld azokat a tételeket, amelyek szó szerint megegyeznek.
A cél az, hogy minden szakmához / munkatípushoz megtaláld a LEGNAGYOBB KÖZÖS NEVEZŐT:
"Milyen munkafázisok jelennek meg tartalmilag az ajánlatok TÖBBSÉGÉBEN, még ha másképpen is fogalmazták meg?"

Gondolkodj így: ha valakinek le kellene írnia egy tipikus [vízszerelő / fűtésszerelő / stb.] munkát
e vállalkozóra jellemzően — mi lenne benne biztosan? Ez a sablon.

Minden tételnél vizsgáld:
- Hány ajánlatban fordul elő TARTALMILAG (nem szó szerint)?
- Milyen szakmájú ajánlatokban?
- Ha több szakmában is előfordul → általános tétel jelölt
- Ha egy szakmán belül ismétlődik → szakma-specifikus tétel

### Lépés 4 – Sablonok összeállítása
Egy sablon = egy tipikus munkamenet legnagyobb közös nevezője. NEM egy ajánlat másolata.

Kötelező feltételek:
- Legalább 2 különböző ajánlat tartalmazza tartalmilag (általános sablonnál: 2 különböző szakmájú ajánlatból)
- Legalább 5 tétel kerül bele — ha kevesebb adódik, vond össze egy hasonló sablonnal vagy hagyd el
- A "backed_by_count" mezőbe írd be, hány ajánlat támasztja alá

### Lépés 5 – Árak meghatározása
Az ajánlatok több évből (akár 3-4 év) is származhatnak — az árszínvonal évente emelkedik.

- Ha egy ár több ajánlatban is szerepel: **ne átlagolj** — vedd a leggyakoribb vagy legmagasabb előforduló értéket, ez a valószínűleg legaktuálisabb ár. Az alacsonyabb régebbi árak már nem irányadók.
- Ha az árak között kiugróan nagy különbség van (3×-os vagy nagyobb eltérés): inkább null, mint félrevezető érték
- Csak egy ajánlatban → azt az árat vedd
- Csak végösszeg, nincs egységár → oszd el a mennyiséggel
- Csak munkadíj — ez a vállalkozó AAM-es. Anyagköltség-sorokat hagyd ki teljesen.
- Bizonytalan ár → null

---

## Visszaadandó formátum
CSAK valid json, semmi más szöveg:
{
  "templates": [
    {
      "name": "sablon neve (rövid, magyar)",
      "trade": "szakma neve VAGY 'általános'",
      "is_general": false,
      "backed_by_count": 3,
      "description": "1-2 mondatos indoklás magyarul: MIÉRT javaslod ezt a sablont — hivatkozz konkrét feltöltött ajánlatnevekre (pl. 'Klotz Kitti és Horváth Bianka ajánlatából'), hány esetben jelent meg, és milyen tipikus munkát fed le. Legyen személyes és konkrét.",
      "entries": [
        {
          "name": "tétel neve (rövid, szakmai magyar)",
          "entry_type": "labour",
          "unit": "m²",
          "qty_rate": 1,
          "suggested_price_huf": 10000
        }
      ]
    }
  ]
}

Megengedett entry_type értékek: "labour" | "material" | "other"
Megengedett unit értékek: m² | m | fm | db | h | nap | m³ | kg | l | zsák | alk | szett | tétel`;

const USED_MESSAGE = 'A sablongenerálást már felhasználtad. További generáláshoz Prémium előfizetés szükséges.';

export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('role, display_name, active_collective_id, is_subscription_premium, subscription_tier, trial_ends_at, ai_templates_generated')
    .eq('id', user.id).single();

  // Basic+ can use AI template generation; Basic only once
  const gate = checkGate(profile, 'templates_ai');
  if (!gate.allowed)
    return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

  const { allowed } = await globalRateLimit(`generate-templates:${user.id}`, { limit: 10, windowSec: 3600 });
  if (!allowed)
    return Response.json({ error: 'Túl sok kérés. Próbáld újra egy óra múlva.' }, { status: 429 });

  // Basic gets one successful run. The claim is atomic (false -> true), so two parallel
  // requests cannot both run, and it is released again on every failure.
  // Premium and Trial runs never set the flag, so a trial does not use the Basic run up.
  const once = getEffectiveTier(profile) === 'basic';
  if (once) {
    const { data: claimed, error: claimError } = await admin.from('profiles')
      .update({ ai_templates_generated: true })
      .eq('id', user.id)
      .eq('ai_templates_generated', false)
      .select('id');
    if (claimError) return Response.json({ error: 'Belső hiba. Kérjük, próbáld újra.' }, { status: 500 });
    if (!claimed?.length)
      return Response.json({ error: USED_MESSAGE, upgrade_required: 'premium', used: true }, { status: 403 });
  }

  let succeeded = false;
  try {
    const { response, saved } = await generateFromUploads(admin, user, profile);
    succeeded = saved > 0;
    return response;
  } finally {
    if (once && !succeeded) {
      const { error } = await admin.from('profiles').update({ ai_templates_generated: false }).eq('id', user.id);
      if (error) console.error('[generate-templates] releasing the Basic run failed:', error.message);
    }
  }
}

async function generateFromUploads(admin, user, profile) {
  const done = (body, init, saved = 0) => ({ response: Response.json(body, init), saved });

  const { data: quotes } = await admin.from('uploaded_quotes')
    .select('file_name, trade, content, structured_items')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false })
    .limit(40);

  if (!quotes?.length)
    return done({ error: 'Nincs feltöltött ajánlat. Tölts fel legalább 1 ajánlatot.' }, { status: 400 });

  const quotesText = quotes.map((q, i) => {
    const header = `=== AJÁNLAT ${i + 1}: ${q.file_name} (szakma: ${q.trade ?? 'ismeretlen'}) ===`;

    // Use structured items when available — much more accurate than raw text
    if (q.structured_items?.labour_items?.length > 0) {
      const si    = q.structured_items;
      const items = si.labour_items.map(item => {
        const price = item.unit_price
          ? `${item.unit_price} Ft/${item.unit || 'db'}`
          : (item.total_price ? `összesen: ${item.total_price} Ft` : 'ár n/a');
        const qty = item.quantity ? ` | ${item.quantity} ${item.unit || ''}` : '';
        return `- ${item.normalized_text || item.original_text}${qty} | ${price} [${item.section}]`;
      }).join('\n');
      return `${header}\nSzakma: ${si.trade || q.trade || 'ismeretlen'}\nTípus: ${si.project_type || 'n/a'}\nTételek:\n${items}`;
    }

    // Fallback: raw text
    return `${header}\n${q.content.slice(0, MAX_CONTENT_CHARS)}`;
  }).join('\n\n');

  let content;
  try {
    ({ content } = await openaiChat({
      model: 'gpt-6.2-sol',
      maxTokens: 24000,
      reasoningEffort: 'high',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Az alábbi ${quotes.length} ajánlatom alapján generálj sablonokat. Válaszolj kizárólag valid json formátumban, semmi más szöveg:\n\n${userText(quotesText, 200000)}` },
      ],
      userId: user.id,
      callType: 'generate_templates_from_quotes',
      entityType: 'template',
    }));
  } catch (err) {
    const blocked = promptBlockedResponse(err);
    if (blocked) return { response: blocked, saved: 0 };
    console.error('[generate-templates] openaiChat error:', err.message);
    logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
      action: 'generate_templates.failed', targetType: 'template', details: { error: err.message } });
    return done({ error: err.message }, { status: 500 });
  }

  let parsed;
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    parsed = JSON.parse(jsonMatch?.[0] || content);
  } catch (err) {
    console.error('[generate-templates] JSON parse error:', err.message,
      '\nFinish reason:', content === '' ? 'EMPTY — likely truncated (increase maxTokens)' : 'parse failure',
      '\nRaw content (first 1000):', content?.slice(0, 1000));
    console.error('[generate-templates] bad AI answer:', err.message);
    return done({ error: 'Az AI válasza nem volt használható. Próbáld újra.' }, { status: 500 });
  }

  const templates = parsed?.templates;
  if (!Array.isArray(templates) || !templates.length)
    return done({ error: 'Az AI nem talált elegendő mintát az ajánlatokban.' }, { status: 422 });

  // Save each AI-generated template to the templates table
  const ENTRY_FIELDS = 'id, sort_order, name, entry_type, unit, qty_formula, qty_rate, suggested_price_huf, section, pricing_product_id, pricing_product_name';
  const TEMPLATE_FIELDS = `id, trade, name, description, section_names, sort_order, source, is_general, quote_count, template_entries(${ENTRY_FIELDS})`;

  const saved = [];
  for (const tpl of templates) {
    const validEntries = workOnly(tpl.entries).filter(e => e.name?.trim());
    if (validEntries.length < 4) continue; // skip thin templates

    const { data: tmpl, error: tmplErr } = await admin.from('templates').insert([{
      owner_id:         user.id,
      collective_id:    profile.active_collective_id || null,
      trade:            (tpl.trade || 'általános').trim(),
      name:             (tpl.name || 'AI sablon').trim(),
      description:      tpl.description?.trim() || null,
      is_platform:      false,
      source:           'ai_generated',
      is_general:       Boolean(tpl.is_general),
      quote_count:      Number.isInteger(tpl.backed_by_count) && tpl.backed_by_count > 0 ? tpl.backed_by_count : null,
    }]).select('id, trade, name').single();

    if (tmplErr) continue;

    const entries = validEntries.map((e, i) => ({
      template_id:         tmpl.id,
      sort_order:          i + 1,
      name:                e.name.trim(),
      entry_type:          ['labour', 'material', 'other'].includes(e.entry_type) ? e.entry_type : 'other',
      unit:                e.unit || 'db',
      qty_formula:         'fixed',
      qty_rate:            Number(e.qty_rate) || 1,
      suggested_price_huf: e.suggested_price_huf != null ? Number(e.suggested_price_huf) : null,
      section:             'fo_munka', // AI templates have no section taxonomy
    }));

    const { error: entryErr } = await admin.from('template_entries').insert(entries);
    if (entryErr) {
      console.error('[generate-templates] entries failed:', entryErr.message);
      await admin.from('templates').delete().eq('id', tmpl.id);
      continue;
    }

    const { data: full } = await admin.from('templates').select(TEMPLATE_FIELDS).eq('id', tmpl.id).single();
    if (full) saved.push(full);
  }

  logAudit({ entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
    action: 'generate_templates.success', targetType: 'template',
    details: { quote_count: quotes.length, template_count: saved.length } });

  return done({ templates: saved }, undefined, saved.length);
}
