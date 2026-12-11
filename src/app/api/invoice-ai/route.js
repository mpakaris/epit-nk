import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { openaiChat } from '@/lib/aiService';
import { checkGate } from '@/lib/checkGate';
import { checkAndIncrementAiUsage } from '@/lib/aiUsage';

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });

    const admin = createAdminClient();
    const { data: profile } = await admin.from('profiles').select('role, subscription_tier, is_subscription_premium, trial_ends_at').eq('id', user.id).single();
    const gate = checkGate(profile, 'ai_prompts');
    if (!gate.allowed) return NextResponse.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

    const usage = await checkAndIncrementAiUsage(user.id);
    if (!usage.allowed) return NextResponse.json({ error: `Elérted a havi AI-korlátot (${usage.limit} hívás). Jövő hónapban újraindul.`, upgrade_required: 'premium' }, { status: 429 });

    const { allowed } = await globalRateLimit(`invoice-ai:${user.id}`, { limit: 20, windowSec: 3600 });
    if (!allowed) return NextResponse.json({ error: 'Túl sok kérés. Kérjük, próbáld újra később.' }, { status: 429 });

    const { imageBase64, pdfText } = await request.json();
    if (!imageBase64 && !pdfText) return NextResponse.json({ error: 'No content provided' }, { status: 400 });

    const SYSTEM_PROMPT = `You are an expert at reading invoices and receipts from any country.

CURRENCY DETECTION:
- Detect the currency from the invoice (look for Ft, HUF, Forint, €, EUR, $, USD, etc.)
- Return the ISO currency code: "HUF", "EUR", "USD", etc.
- All monetary values must be in that detected currency — do NOT convert.

METADATA EXTRACTION:
- invoiceNumber: the invoice identifier (Számlaszám, Számla sorszáma, Invoice No., Rechnungsnummer, etc.). Return null if not found.
- kelteDatum: the issue/creation date of the invoice (Kelt, Kiállítás dátuma, Rechnungsdatum, Issue date). Return as "YYYY-MM-DD" or null.
- teljesitesDatum: the completion/performance date (Teljesítés dátuma, Leistungsdatum, Date of performance). Return as "YYYY-MM-DD" or null.
- fizetesiDatum: the payment due date (Fizetési határidő, Fälligkeitsdatum, Payment due, Due date). Return as "YYYY-MM-DD" or null.
- paymentType: classify as "eloleg" if the invoice is explicitly labelled as an advance/előleg/Anzahlung, "vegszamla" if explicitly a final invoice/végszámla/Schlussrechnung, otherwise null.

EXTRACTION RULES — read carefully:
- Only extract values that are CLEARLY and LEGIBLY printed on the invoice. Never guess, estimate, or calculate a value you cannot directly read.
- If a unit price is not printed (only a line total is shown), set unitPrice to 0.
- If a quantity is not printed, set quantity to 1.
- If a line total is not printed, set total to 0.
- grandTotal = the final amount to pay (look for: Végösszeg, Fizetendő, Összesen, Total, Total à payer, Gesamtbetrag, etc.) — only the brutto/gross/VAT-inclusive amount.
- Do NOT include VAT rows, discount rows, or subtotals as line items — only actual products or services.
- Do NOT invent or infer line items that are not on the invoice.

Hungarian invoice terms for reference:
- Megnevezés / Termék = item name
- Mennyiség / Menny. = quantity
- Egységár / Nettó egységár = unit price
- Összeg / Sor összeg / Bruttó = line total (prefer brutto)
- ÁFA / AFA = VAT (skip as line item)
- Fizetendő / Végösszeg = grand total`;

    const RESPONSE_FORMAT = { type: 'json_schema', json_schema: { name: 'invoice_analysis', strict: true, schema: { type: 'object', properties: { currency: { type: 'string' }, invoiceNumber: { type: ['string', 'null'] }, kelteDatum: { type: ['string', 'null'] }, teljesitesDatum: { type: ['string', 'null'] }, fizetesiDatum: { type: ['string', 'null'] }, paymentType: { type: ['string', 'null'] }, lineItems: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, quantity: { type: 'number' }, unitPrice: { type: 'number' }, total: { type: 'number' } }, required: ['name', 'quantity', 'unitPrice', 'total'], additionalProperties: false } }, grandTotal: { type: 'number' } }, required: ['currency', 'invoiceNumber', 'kelteDatum', 'teljesitesDatum', 'fizetesiDatum', 'paymentType', 'lineItems', 'grandTotal'], additionalProperties: false } } };

    let messages;
    if (pdfText) {
      console.log('[invoice-ai] PDF text path — chars:', pdfText.length);
      messages = [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Extract all line items and the grand total from this invoice text:\n\n${pdfText}` },
      ];
    } else {
      const mimeType = imageBase64.startsWith('data:') ? imageBase64.split(';')[0].split(':')[1] : 'image/jpeg';
      const base64   = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      console.log('[invoice-ai] image path —', { mimeType, estimatedKB: Math.round(base64.length * 0.75 / 1024) });
      messages = [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: [
          { type: 'text', text: 'Extract all line items and the grand total from this invoice.' },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}`, detail: 'high' } },
        ]},
      ];
    }

    let parsed;
    try {
      const model = pdfText ? 'gpt-4o-mini' : 'gpt-4o';
      const { content } = await openaiChat({
        messages, model, temperature: 0, maxTokens: 2000,
        responseFormat: RESPONSE_FORMAT,
        callType: 'invoice_ocr', userId: user.id, entityType: 'invoice',
      });
      console.log('[invoice-ai] OpenAI raw response:', content);
      parsed = JSON.parse(content);
      console.log('[invoice-ai] parsed result:', JSON.stringify(parsed, null, 2));
    } catch (err) {
      console.error('[invoice-ai] OpenAI call failed:', err?.message || err);
      return NextResponse.json({ vendor: '', currency: 'HUF', lineItems: [], grandTotal: 0 });
    }

    // Validate and sanitize — never trust external API responses
    const VALID_CURRENCIES = new Set(['HUF', 'EUR', 'USD', 'GBP', 'CHF', 'CZK', 'PLN', 'RON']);
    const VALID_PAYMENT_TYPES = new Set(['eloleg', 'vegszamla', 'reszlet', 'other']);
    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

    const currency    = VALID_CURRENCIES.has(parsed.currency) ? parsed.currency : 'HUF';
    const grandTotal  = typeof parsed.grandTotal === 'number' && isFinite(parsed.grandTotal) && parsed.grandTotal >= 0
      ? Math.round(parsed.grandTotal)
      : 0;
    const invoiceNumber   = typeof parsed.invoiceNumber === 'string' && parsed.invoiceNumber.trim() ? parsed.invoiceNumber.trim().substring(0, 100) : null;
    const kelteDatum      = typeof parsed.kelteDatum === 'string' && DATE_RE.test(parsed.kelteDatum) ? parsed.kelteDatum : null;
    const teljesitesDatum = typeof parsed.teljesitesDatum === 'string' && DATE_RE.test(parsed.teljesitesDatum) ? parsed.teljesitesDatum : null;
    const fizetesiDatum   = typeof parsed.fizetesiDatum === 'string' && DATE_RE.test(parsed.fizetesiDatum) ? parsed.fizetesiDatum : null;
    const paymentType     = VALID_PAYMENT_TYPES.has(parsed.paymentType) ? parsed.paymentType : null;
    const rawItems  = Array.isArray(parsed.lineItems) ? parsed.lineItems.slice(0, 100) : [];
    const lineItems = rawItems.map(item => ({
      name:      String(item?.name ?? '').substring(0, 500),
      quantity:  typeof item?.quantity === 'number' && isFinite(item.quantity) ? item.quantity : 1,
      unitPrice: typeof item?.unitPrice === 'number' && isFinite(item.unitPrice) ? Math.round(item.unitPrice) : 0,
      total:     typeof item?.total === 'number' && isFinite(item.total) ? Math.round(item.total) : 0,
    }));

    return NextResponse.json({ currency, invoiceNumber, kelteDatum, teljesitesDatum, fizetesiDatum, paymentType, lineItems, grandTotal });
  } catch (err) {
    console.error('Invoice AI error:', err);
    return NextResponse.json({ currency: 'HUF', lineItems: [], grandTotal: 0 });
  }
}
