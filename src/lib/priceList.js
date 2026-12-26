/**
 * The labour price list (table labour_rates) as AI context. The model only picks a row
 * by its code; the price itself always comes from the database, never from the model.
 */
import { priceKey } from '@/lib/aiContext';

// The model may write metres as "m"; the list counts running metres as "fm"
const unitKey = unit => String(unit || '').trim().toLowerCase().replace('²', '2').replace('³', '3').replace(/^m$/, 'fm');

export async function fetchPriceList(admin) {
  try {
    const { data } = await admin.from('labour_rates')
      .select('*') // `steps` exists from migration 228
      .eq('is_active', true)
      .order('trade').order('sort_order');
    return (data || []).map((row, i) => ({ ...row, code: `P${i + 1}` }));
  } catch {
    return []; // lines without a price are still lines
  }
}

export function priceListBlock(list) {
  if (!list.length) return '';
  return `ÁRLISTA (kód | szakma | munka | egység):
${list.map(r => `${r.code} | ${r.trade} | ${r.description} | ${r.unit}${r.steps?.length ? ` | magában foglalja: ${r.steps.join(', ')}` : ''}`).join('\n')}

Minden tételhez add meg a "price_code" mezőt: annak az árlista-sornak a kódját, amelyik UGYANAZT a munkát jelenti.
Ilyenkor a tétel egysége egyezzen meg az árlista egységével (óradíjnál "h" és becsült óraszám).
Ha nincs egyértelműen egyező sor, "price_code": null. Ne válassz csak hasonló szavak alapján
(a fugázás nem csempézés), és egy átfogó árat ne rendelj a munka egy részlépéséhez.
Mindig a legkonkrétabb sort válaszd (homlokzat szigetelése: homlokzati sor, nem más szigetelés).
Ahol a sornál "magában foglalja" szerepel, az EGY tétel: válaszd azt a sort, és a felsorolt részlépéseket
ne vedd fel külön tételként (ez kivétel az "egy tétel = egy munka" szabály alól).`;
}

/**
 * Unit price per line, or null: the user's own template price first, else the price list
 * row the model picked, if its unit fits.
 * @param {Array<{ name: string, unit: string, price_code?: string }>} lines
 */
export function priceLines(lines, { own = new Map(), list = [] } = {}) {
  const byCode = new Map(list.map(r => [r.code, r]));
  return lines.map(line => {
    const mine = own.get(priceKey(line.name, line.unit));
    if (mine != null) return mine;
    const row = byCode.get(line.price_code);
    return row && unitKey(row.unit) === unitKey(line.unit) ? row.rate_huf : null;
  });
}

/** The steps of the row the model picked, if its unit fits (same rule as for the price). */
export function stepsFor(line, list = []) {
  const row = list.find(r => r.code === line.price_code);
  return row && unitKey(row.unit) === unitKey(line.unit) ? row.steps || [] : [];
}
