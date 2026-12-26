/**
 * Shared work-program pipeline for the survey voice route and the quote AI route.
 *
 * Returns the lines with prices — callers handle DB insertion.
 */
import { openaiChat } from '@/lib/aiService';
import { fetchOwnTemplates, fetchDefaultTemplates, fetchPastQuoteContext } from '@/lib/aiContext';
import { LABOUR_RULES, MAX_LINES, WORK_TYPES, contextBlock, workOnly } from '@/lib/labourPrompt';
import { lineQuantity } from '@/lib/aiQuantity';
import { fetchPriceList, priceListBlock, priceLines, stepsFor } from '@/lib/priceList';
import { userText } from './promptGuard';

const MODEL = 'gpt-6.2-sol';

export { TRADE_KEYWORDS } from '@/lib/tradeKeywords';

/**
 * @returns {{ entries: Array<{ name, description, width_m, length_m, height_m,
 *   size_m2, window_count, door_count, items: Array<{
 *     short_name, description, quantity, unit, entry_type,
 *     suggested_unit_price_huf, suggested_price_huf, is_price_estimated }> }> }}
 */
export async function generateWorkProgram(admin, {
  text,
  userId,
  callType = 'generate_work_program',
  entityType = null,
  entityId = null,
}) {
  const combinedText = text.trim();
  const sessionId = crypto.randomUUID();

  const [own, defaults, past, priceList] = await Promise.all([
    fetchOwnTemplates(admin, userId),
    fetchDefaultTemplates(admin, combinedText),
    fetchPastQuoteContext(admin, userId, combinedText, { sessionId, entityType, entityId }),
    fetchPriceList(admin),
  ]);
  const context = contextBlock({ own: own.text, defaults, past });

  const systemPrompt = `Te egy tapasztalt magyar építőipari vállalkozó vagy. Leírás alapján rövid munkaprogramot készítesz helyiségekre és munkaterületekre.

Válaszolj UGYANAZON A NYELVEN, mint a leírás. Csak érvényes JSON-t adj vissza.
Minden bejegyzés "items" tömbje legyen nem üres. Árat ne adj meg.

${LABOUR_RULES}
${context ? `\n${context}\n` : ''}
${priceListBlock(priceList)}
MENNYISÉG:
- Felületarányos munka (festés, vakolás, burkolás, gipszkarton, szigetelés, parketta, csiszolás): m².
- Egyéb: "db" a darabolható munkánál, különben "alk" 1 mennyiséggel (átalány).
- Ha price_code-ot adsz, a unit az árlista-sor egysége legyen (fm, h is lehet), a quantity ebben az egységben.
- Ha csak alapterület ismert: oldal = √terület, belmagasság 3 m. Falfelület = kerület × magasság − ablak × 1,5 − ajtó × 2.`;

  const userPrompt = `Készíts munkaprogramot JSON formátumban.

Leírás:
${userText(combinedText)}

Helyiségenként: név (ha nem egyértelmű: "Általános") és az elhangzott méretek.

{
  "entries": [
    {
      "name": "string",
      "description": "string or null",
      "width_m": number or null,
      "length_m": number or null,
      "height_m": number or null,
      "size_m2": number or null,
      "window_count": number or null,
      "door_count": number or null,
      "items": [
        { "short_name": "string (max 6 szó)", "description": "string or null", "quantity": number, "unit": "string", "entry_type": "labour|transport|equipment|other", "price_code": "string or null" }
      ]
    }
  ]
}`;

  const { content } = await openaiChat({
    messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
    model: MODEL, maxTokens: 10000, reasoningEffort: 'medium',
    callType, userId, sessionId, entityType, entityId,
  });

  const aiData = JSON.parse(content);
  const rawEntries = (aiData.entries || []).slice(0, 30);
  const entries = [];
  for (const e of rawEntries) {
    const items = workOnly(e.items)
      .slice(0, MAX_LINES)
      .map(item => ({
        ...item,
        short_name:  (item.short_name || item.description || item.name)?.toString().trim(),
        description: item.description?.toString().trim() || null,
        entry_type:  WORK_TYPES.includes(item.entry_type) ? item.entry_type : 'labour',
      }))
      .filter(item => item.short_name);

    if (!items.length) continue;

    const prices = priceLines(items.map(i => ({ name: i.short_name, unit: i.unit, price_code: i.price_code })), { own: own.prices, list: priceList });

    const pricedItems = items.map((item, j) => {
      const { quantity: qty } = lineQuantity({ unit: item.unit, rate: item.quantity });
      const unitPrice = prices[j] != null ? Math.round(prices[j]) : null;
      return {
        short_name:               item.short_name,
        description:              item.description,
        steps:                    stepsFor({ unit: item.unit, price_code: item.price_code }, priceList),
        quantity:                 qty,
        unit:                     item.unit || null,
        entry_type:               item.entry_type,
        suggested_unit_price_huf: unitPrice,
        suggested_price_huf:      unitPrice != null ? Math.round(qty * unitPrice) : null,
        is_price_estimated:       unitPrice != null,
      };
    });

    const wNum = e.width_m  != null ? Number(e.width_m)  : null;
    const lNum = e.length_m != null ? Number(e.length_m) : null;

    entries.push({
      name:         (e.name || 'Általános').trim().slice(0, 200),
      description:  e.description?.trim() || null,
      width_m:      wNum,
      length_m:     lNum,
      height_m:     e.height_m    != null ? Number(e.height_m)    : null,
      size_m2:      e.size_m2     != null ? Number(e.size_m2)     : (wNum > 0 && lNum > 0 ? wNum * lNum : null),
      window_count: e.window_count != null ? Number(e.window_count) : 0,
      door_count:   e.door_count   != null ? Number(e.door_count)   : 0,
      items:        pricedItems,
    });
  }

  return { entries };
}
