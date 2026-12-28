import { createClient }         from '@/lib/supabase/server';
import { createAdminClient }   from '@/lib/supabase/admin';
import { globalRateLimit }     from '@/lib/rateLimitGlobal';
import { logAudit }            from '@/lib/audit';
import { openaiChat, openaiEmbed } from '@/lib/aiService';
import { aiPromptBlock } from '@/lib/aiGate';
import { userText, promptBlockedResponse } from '@/lib/promptGuard';
import { workOnly } from '@/lib/labourPrompt';

const SECTION_KEYS = ['bontas','terulet_elokezes','aljzat_elokezes','fo_munka','takaritas','befejezas'];

// ── Shared helpers ──────────────────────────────────────────────────────────

async function embed(text, userId) {
  const { embedding } = await openaiEmbed({ input: text.trim(), userId, callType: 'embed_template' });
  return embedding;
}

async function gpt(messages, maxTokens = 1200, userId) {
  const { content } = await openaiChat({
    messages, model: 'gpt-5.2', reasoningEffort: 'low',
    // Thinking counts against the limit, so the answer gets room on top of it
    maxTokens: maxTokens + 2000,
    userId, callType: 'ai_template_generate',
  });
  return JSON.parse(content);
}

async function searchKB(admin, queryEmbedding, matchCount = 8) {
  const POOL = Math.max(40, matchCount * 5);
  const { data: pool } = await admin.rpc('knowledge_base_search', {
    query_embedding: queryEmbedding,
    match_count:     POOL,
    filter_source:   null,
    filter_doc_type: null,
  });
  if (!pool?.length) return [];
  const countBySource = {}, countByDoc = {}, chunks = [];
  for (const c of pool) {
    const src = countBySource[c.source] ?? 0;
    const dk  = `${c.source}:${c.document_name.replace(/\s+\(\d+\/\d+\)$/, '')}`;
    const doc = countByDoc[dk] ?? 0;
    if (src < 3 && doc < 2) {
      chunks.push(c);
      countBySource[c.source] = src + 1;
      countByDoc[dk] = doc + 1;
    }
    if (chunks.length >= matchCount) break;
  }
  return chunks;
}

function ensureSections(result) {
  if (!result.sections || typeof result.sections !== 'object') result.sections = {};
  for (const k of SECTION_KEYS) {
    if (!Array.isArray(result.sections[k])) result.sections[k] = [];
  }
  return result;
}

// ── Template generation ──────────────────────────────────────────────────────
// A short, labour-only template: the backbone of the job, which the user completes.

async function buildTemplate(description, workType, answers, lang, hourlyHuf, userId) {
  const answersText = Object.entries(answers).map(([k, v]) => `${k}: ${v}`).join(', ') || 'none';
  const result = await gpt([{
    role: 'user',
    content: `You write a short quote template for a Hungarian contractor.
LANGUAGE: all "name" values must be in ${lang}. Generic technical terms, no brand names.

RULES:
- LABOUR ONLY. Never add materials, tools or products.
- One entry is exactly ONE work step the user can delete or price on its own. Never join two jobs:
  no "and", "&", "+", "/" or comma lists in a name (e.g. "Skimming walls" and "Painting walls" are two entries).
- Usually 6-8 entries for a room renovation, 1-3 for one small task. Only what this job needs;
  nothing that is known only after opening up.
- Judge the size (light refresh, medium with preparation, full renovation) and keep to it.
- suggested_price_huf is the labour price per unit at ${hourlyHuf} HUF/hour, or null if unsure.
- unit: "m²" | "fm" | "db" | "alk"

SECTIONS (put each entry in one; most may stay empty):
bontas = demolition, terulet_elokezes = site protection, aljzat_elokezes = surface preparation,
fo_munka = the main work, takaritas = rubble and cleaning, befejezas = fixtures and finishing.

Work type: ${userText(workType ?? 'general', 100)}
Description: ${userText(description)}
Clarifications: ${userText(answersText)}

Return ONLY valid JSON:
{
  "template_name": "Template name in ${lang}",
  "sections": { "bontas": [ { "name": "", "entry_type": "labour", "unit": "m²", "qty_rate": 1, "suggested_price_huf": null } ], "terulet_elokezes": [], "aljzat_elokezes": [], "fo_munka": [], "takaritas": [], "befejezas": [] }
}`,
  }], 1600, userId);

  ensureSections(result);
  for (const k of SECTION_KEYS) result.sections[k] = workOnly(result.sections[k]);
  return result;
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(request) {
  try {
    return await handlePost(request);
  } catch (e) {
    const blocked = promptBlockedResponse(e);
    if (blocked) return blocked;
    throw e;
  }
}

async function handlePost(request) {
  // Reset per-request token counter
  gpt._tokens = { in: 0, out: 0 };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { allowed } = await globalRateLimit(`ai-template:${user.id}`, { limit: 20, windowSec: 3600 });
  if (!allowed) return Response.json({ error: 'Túl sok kérés. Próbáld egy óra múlva.' }, { status: 429 });

  if (!process.env.OPEN_AI_OCR_KEY) return Response.json({ error: 'AI nincs konfigurálva.' }, { status: 500 });

  const body = await request.json().catch(() => ({}));
  const { description, work_type, phase = 'analyze', answers = {}, locale = 'hu', hourly_rate = 10000 } = body;
  const lang     = locale === 'en' ? 'English' : locale === 'de' ? 'German' : 'Hungarian';
  const hourlyHuf = Math.max(1000, parseInt(hourly_rate) || 10000);

  if (!description?.trim()) return Response.json({ error: 'description kötelező' }, { status: 400 });

  const aiBlocked = await aiPromptBlock(user.id, { count: phase !== 'analyze' });
  if (aiBlocked) return aiBlocked;

  const admin = createAdminClient();

  // ── Phase 1: Analyze — decide if clarifying questions are needed ────────────
  if (phase === 'analyze') {
    const embedding = await embed(`${description} ${work_type ?? ''}`, user.id);
    const chunks    = await searchKB(admin, embedding, 5);
    const kbContext = chunks.map(c => `[${c.document_name}]\n${c.content.slice(0, 400)}`).join('\n\n---\n\n');

    const result = await gpt([{
      role: 'user',
      content: `You are an expert in Hungarian construction practice.
Analyse the job description. Decide: are 1–2 clarifying questions needed to build an accurate template?

LANGUAGE: Write all question texts in ${lang}. The user's app language is ${lang}.

RULES:
- Only ask if the answer would SIGNIFICANTLY change the template structure
- If the description is already clear, do NOT ask (e.g. "bathroom tiling" → obviously a wet room, no question needed)
- Max 2 questions
- ALWAYS provide the options array — never rely on yes/no being implied
- Options must be short labels (1–4 words each), max 5 options per question
- For simple yes/no: options: ["Yes", "No"] (in ${lang})
- For scales or conditions: use clear labels like ["Good condition", "Minor cracks", "Major damage"]
- For categories: ["Indoor", "Outdoor", "Both"] etc.

GOOD question examples:
  text: "Is there demolition work?", options: ["Yes, full tearout", "Yes, partial", "No demolition"]
  text: "What is the subfloor condition?", options: ["Good", "Minor cracks", "Major damage", "Missing sections"]
  text: "Indoor or outdoor?", options: ["Indoor", "Outdoor"]

BAD question examples (do NOT use):
  "Is the existing subfloor in good condition or does it need repairs? Yes/No" ← compound, confusing

Work type: ${userText(work_type ?? 'general', 100)}
Description: ${userText(description)}
Knowledge base context: ${kbContext || '(none)'}

Return ONLY JSON (no other text):
{
  "status": "ready" | "needs_clarification",
  "questions": [
    {
      "key": "short_snake_case_identifier",
      "text": "Short, clear question in ${lang}?",
      "options": ["Option 1", "Option 2", "Option 3"]
    }
  ]
}`,
    }], 300, user.id);

    await logAudit({
      entityId: null, userId: user.id, userName: user.email,
      action: 'AI_TEMPLATE_ANALYZE', targetType: 'template', targetId: null,
      targetName: description.slice(0, 100),
      details: { work_type, phase: 'analyze', status: result.status, questions: result.questions?.length ?? 0, tokens_in: gpt._tokens.in, tokens_out: gpt._tokens.out, tokens_total: gpt._tokens.in + gpt._tokens.out },
    });

    return Response.json({ status: result.status ?? 'ready', questions: result.questions ?? [] });
  }

  // ── Phase 2: Generate ──────────────────────────────────────────────────────
  if (phase === 'generate') {
    const template = await buildTemplate(description, work_type, answers, lang, hourlyHuf, user.id);
    const totalEntries = SECTION_KEYS.reduce((s, k) => s + template.sections[k].length, 0);

    await logAudit({
      entityId: null, userId: user.id, userName: user.email,
      action: 'AI_TEMPLATE_GENERATE', targetType: 'template', targetId: null,
      targetName: description.slice(0, 100),
      details: { work_type, phase: 'generate', total_entries: totalEntries, tokens_in: gpt._tokens.in, tokens_out: gpt._tokens.out, tokens_total: gpt._tokens.in + gpt._tokens.out },
    });

    return Response.json({
      template_name: template.template_name ?? description,
      work_type:     work_type ?? 'altalanos',
      sections:      template.sections,
      sources:       [],
    });
  }

  return Response.json({ error: 'Érvénytelen phase paraméter.' }, { status: 400 });
}
