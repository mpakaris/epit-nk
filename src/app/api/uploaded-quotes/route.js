import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkGate } from '@/lib/checkGate';
import { getEffectiveTier } from '@/lib/featureGates';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { openaiChat, openaiEmbed } from '@/lib/aiService';
import { uploadToR2, deleteFromR2 } from '@/lib/r2';
import { extractDocumentText } from '@/lib/documentExtract';
import { TRADE_KEYWORDS } from '@/lib/generateWorkProgram';
import { logAudit } from '@/lib/audit';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';
import { MODELS } from '@/lib/aiModels';

const MAX_BYTES      = 10 * 1024 * 1024; // 10 MB
const MAX_EMBED_CHARS = 8000;
const MAX_BATCH      = 40; // allow full multi-year history upload in one go
const MAX_BASIC_STORED = 20;

// Accepted MIME types and extensions
const ACCEPTED_MIME = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const ACCEPTED_EXT = /\.(pdf|docx|doc|jpg|jpeg|png|webp|heic|heif)$/i;

function formatMime(mimeType, fileName) {
  const name = (fileName || '').toLowerCase();
  if (mimeType && ACCEPTED_MIME.has(mimeType.split(';')[0].toLowerCase())) {
    return mimeType.split(';')[0].toLowerCase();
  }
  // Fallback by extension
  if (name.endsWith('.pdf'))  return 'application/pdf';
  if (name.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (name.endsWith('.doc'))  return 'application/msword';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.png'))  return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.heic') || name.endsWith('.heif')) return 'image/heic';
  return mimeType || '';
}

function detectTradeFromKeywords(text) {
  if (!text) return null;
  const lower = text.toLowerCase();
  for (const [re, trade] of TRADE_KEYWORDS) {
    if (re.test(lower)) return trade;
  }
  return null;
}

const STRUCTURE_SYSTEM = `Te egy magyar árajánlat-elemző szakértő vagy.
Strukturált JSON formában add vissza a munkadíj-tételeket az ajánlatból.

SZABÁLYOK:
- Csak munkadíj-tételeket tárolj — anyagköltséget NEM, ha anyagköltség-sor van, hagyd ki
- normalized_text: kanonikus, rövid megnevezés — úgy fogalmazd meg, ahogy egy szakember mondaná,
  nem ahogy a vállalkozó véletlenül leírta. Ez lesz a sablon alapja.
  Pl. "Régi csempe leverése" → "Meglévő burkolat bontása"
      "Fal szilikon" → "Szilikonozás"
      "Radi leszedés" → "Radiátor eltávolítása"
- section értékek: bontas | terulet_elokezes | aljzat_elokezes | fo_munka | takaritas | befejezas
- Ha nincs egységár, csak végösszeg: unit_price=null, total_price=összeg
- Ha bizonytalan a mennyiség: quantity=null, unit=null
- Ha bizonytalan az ár: mindkettő null

CSAK valid json válasz:
{
  "trade": "főszakma (pl. vízszerelő, burkoló, festő, fűtésszerelő, kőműves)",
  "project_type": "munkatípus (pl. fürdőszoba felújítás, fűtéskorszerűsítés)",
  "labour_items": [
    {
      "original_text": "pontosan ahogy az ajánlatban szerepel",
      "normalized_text": "normalizált kanonikus megnevezés",
      "section": "fo_munka",
      "quantity": 25,
      "unit": "m²",
      "unit_price": 5000,
      "total_price": 125000
    }
  ]
}`;

async function extractStructuredItems(rawText, userId, sessionId) {
  if (!rawText || rawText.length < 30) return null;
  try {
    const { content } = await openaiChat({
      model:         MODELS.small,
      maxTokens:     4000,
      responseFormat: { type: 'json_object' },
      messages: [
        { role: 'system', content: STRUCTURE_SYSTEM },
        { role: 'user',   content: `Elemezd ezt az ajánlatot és add vissza json formátumban:\n\n${userText(rawText, 10000)}` },
      ],
      userId,
      sessionId,
      callType:   'quote_structured_extraction',
      entityType: 'uploaded_quote',
    });
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed?.labour_items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('role, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', user.id).single();

  const gate = checkGate(profile, 'upload_quotes');
  if (!gate.allowed)
    return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

  const { data: uploads } = await admin.from('uploaded_quotes')
    .select('id, file_name, trade, file_format, created_at')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false });

  return Response.json({ uploads: uploads || [] });
}

export async function POST(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('role, display_name, is_subscription_premium, subscription_tier, trial_ends_at, ai_templates_generated')
    .eq('id', user.id).single();

  const gate = checkGate(profile, 'upload_quotes');
  if (!gate.allowed)
    return Response.json({ error: gate.error, upgrade_required: gate.upgradeTarget }, { status: 403 });

  const { allowed } = await globalRateLimit(`quote-upload:${user.id}`, { limit: 40, windowSec: 3600 });
  if (!allowed)
    return Response.json({ error: 'Túl sok feltöltés. Próbáld újra egy óra múlva.' }, { status: 429 });

  const formData = await request.formData();
  const files    = formData.getAll('file').filter(f => typeof f !== 'string');

  if (!files.length)
    return Response.json({ error: 'Hiányzó fájl.' }, { status: 400 });
  if (files.length > MAX_BATCH)
    return Response.json({ error: `Egyszerre legfeljebb ${MAX_BATCH} fájlt tölthetsz fel.` }, { status: 400 });

  // Basic generates templates once: uploads after that run would only cost AI calls.
  // Until then Basic keeps at most as many files as the upload sheet shows.
  if (getEffectiveTier(profile) === 'basic') {
    if (profile.ai_templates_generated)
      return Response.json({ error: 'A sablongenerálást már felhasználtad. További generáláshoz Prémium előfizetés szükséges.', upgrade_required: 'premium' }, { status: 403 });
    const { count } = await admin.from('uploaded_quotes')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', user.id);
    if ((count ?? 0) + files.length > MAX_BASIC_STORED)
      return Response.json({ error: `Legfeljebb ${MAX_BASIC_STORED} ajánlatot tárolhatsz.`, upgrade_required: 'premium' }, { status: 403 });
  }

  // Single session ID for the whole batch — groups all AI calls in the superadmin log
  const batchSessionId = crypto.randomUUID();

  const results = [];

  for (const file of files) {
    const entry = { file_name: file.name, ok: false };

    const resolvedMime = formatMime(file.type, file.name);
    if (!resolvedMime || (!ACCEPTED_MIME.has(resolvedMime) && !ACCEPTED_EXT.test(file.name || ''))) {
      entry.error = 'Csak PDF, Word (docx), JPG, PNG vagy WebP fájlok tölthetők fel.';
      results.push(entry);
      continue;
    }
    if (file.size > MAX_BYTES) {
      entry.error = 'A fájl legfeljebb 10 MB lehet.';
      results.push(entry);
      continue;
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // ── 1. Store original in R2 ───────────────────────────────────────────────
    const ext    = (file.name || 'file').split('.').pop().toLowerCase() || 'bin';
    const r2Key  = `uploaded-quotes/${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    let r2Stored = false;
    try {
      await uploadToR2(r2Key, buffer, resolvedMime);
      r2Stored = true;
    } catch (err) {
      const blocked = promptBlockedResponse(err);
      if (blocked) return blocked;
      console.error('[uploaded-quotes] R2 upload failed:', err.message);
      // Non-fatal — continue without R2 backup
    }

    // ── 2. Extract text ───────────────────────────────────────────────────────
    const { text: content, format: fileFormat, error: extractErr } =
      await extractDocumentText(buffer, resolvedMime, file.name, { userId: user.id, sessionId: batchSessionId });

    // A file that ends up with no record is removed again: nothing could ever delete it later
    const dropStored = () => r2Stored && deleteFromR2(r2Key).catch(err => console.error('[uploaded-quotes] R2 cleanup failed:', err.message));

    if (!content) {
      await dropStored();
      entry.error = extractErr || 'A fájlból nem sikerült szöveget kinyerni.';
      results.push(entry);
      continue;
    }

    // ── 3. Structured extraction (LLM) ────────────────────────────────────────
    const structuredItems = await extractStructuredItems(content, user.id, batchSessionId);
    const trade = structuredItems?.trade || detectTradeFromKeywords(content);

    // ── 4. Embedding ──────────────────────────────────────────────────────────
    let embedding = null;
    try {
      const { embedding: vec } = await openaiEmbed({
        input:      content.slice(0, MAX_EMBED_CHARS),
        callType:   'quote_upload_embed',
        userId:     user.id,
        sessionId:  batchSessionId,
        entityType: 'uploaded_quote',
      });
      embedding = vec;
    } catch {
      // non-fatal
    }

    // ── 5. Persist ────────────────────────────────────────────────────────────
    const { data: record, error: dbErr } = await admin.from('uploaded_quotes').insert([{
      owner_id:          user.id,
      file_name:         file.name,
      trade:             trade ?? null,
      content,
      content_embedding: embedding,
      r2_key:            r2Stored ? r2Key : null,
      file_format:       fileFormat,
      structured_items:  structuredItems ?? null,
    }]).select('id, file_name, trade, file_format, created_at').single();

    if (dbErr) {
      await dropStored();
      console.error('[uploaded-quotes] save failed:', dbErr.message);
      entry.error = 'A fájl mentése nem sikerült.';
      results.push(entry);
      continue;
    }

    entry.ok     = true;
    entry.upload = record;
    results.push(entry);
  }

  const uploaded = results.filter(r => r.ok).map(r => r.upload);
  const errors   = results.filter(r => !r.ok).map(r => ({ file_name: r.file_name, error: r.error }));

  logAudit({
    entityId: user.id, userId: user.id, userName: profile?.display_name || user.email,
    action: 'uploaded_quote.batch_created', targetType: 'uploaded_quote',
    details: { total: files.length, uploaded: uploaded.length, errors: errors.length },
  });

  return Response.json({ uploaded, errors }, { status: 201 });
}
