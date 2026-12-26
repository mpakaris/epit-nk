/**
 * Centralized AI service — single entry point for all AI calls in the web app.
 *
 * Every call is automatically logged to wa_ai_usage with:
 *   user_id, call_type, entity context, prompt, response, tokens, cost.
 *
 * Usage:
 *   import { openaiChat, openaiEmbed, elevenLabsTranscribe } from '@/lib/aiService';
 *
 *   const { content } = await openaiChat({
 *     messages: [...],
 *     callType: 'fill_entry',
 *     userId: user.id,
 *     entityType: 'survey',
 *     entityId: surveyId,
 *   });
 */

import { createAdminClient } from '@/lib/supabase/admin';
import { guardMessages, fencedText, detectInjection, leaksInstructions, PromptBlockedError, SCREEN_PROMPT } from './promptGuard';
import { logAudit } from './audit';
import { MAX_AUDIO_SECONDS } from './audioLimits';

const OPENAI_KEY  = process.env.OPEN_AI_OCR_KEY;
const ELEVEN_KEY  = process.env.ELEVEN_LABS_SPEECH_TO_TEXT_API_KEY;

// Fallback rates (used if DB fetch fails)
const FALLBACK_RATES = {
  openai_input:    2.5e-6,
  openai_output:   10e-6,
  elevenlabs_sec:  5.5556e-5,   // $0.20/hour (Scribe v3)
};

// In-memory cache — refreshed every 5 minutes
let _rateCache = null;
let _rateCacheAt = 0;
const RATE_TTL_MS = 5 * 60 * 1000;

async function loadRates() {
  const now = Date.now();
  if (_rateCache && now - _rateCacheAt < RATE_TTL_MS) return _rateCache;
  try {
    const admin = createAdminClient();
    const { data } = await admin.from('wa_ai_rates').select('provider, model, metric, cost_usd');
    if (data?.length) {
      const map = {};
      for (const r of data) map[`${r.provider}|${r.model}|${r.metric}`] = Number(r.cost_usd);
      _rateCache = map;
      _rateCacheAt = now;
      return map;
    }
  } catch { /* fall through to defaults */ }
  return null;
}

function getRateFromMap(map, model, metric, fallback) {
  if (!map) return fallback;
  // Try exact model match first, then any matching metric
  const exact = map[`openai|${model}|${metric}`];
  if (exact != null) return exact;
  const any = Object.entries(map).find(([k]) => k.endsWith(`|${metric}`));
  return any ? any[1] : fallback;
}

async function tokenCostMicro(model, tokensIn, tokensOut) {
  const map = await loadRates();
  const inRate  = getRateFromMap(map, model, 'input_tokens',  FALLBACK_RATES.openai_input);
  const outRate = getRateFromMap(map, model, 'output_tokens', FALLBACK_RATES.openai_output);
  return {
    costMicro: Math.round(((tokensIn || 0) * inRate + (tokensOut || 0) * outRate) * 1_000_000),
    snapshot:  { model, input_tokens: inRate, output_tokens: outRate, fetched_at: new Date().toISOString() },
  };
}

async function elevenLabsCostMicro(audioSeconds) {
  const map = await loadRates();
  const secRate = map?.['elevenlabs|scribe_v3|audio_seconds'] ?? map?.['elevenlabs|scribe_v2|audio_seconds'] ?? FALLBACK_RATES.elevenlabs_sec;
  return {
    costMicro: Math.round((audioSeconds || 0) * secRate * 1_000_000),
    snapshot:  { model: 'scribe_v3', audio_seconds: secRate, fetched_at: new Date().toISOString() },
  };
}

function hasVisionContent(messages) {
  return messages.some(m =>
    Array.isArray(m.content) && m.content.some(c => c.type === 'image_url')
  );
}

function safePromptText(messages) {
  if (hasVisionContent(messages)) {
    const textParts = messages.map(m =>
      typeof m.content === 'string' ? m.content : '[vision content]'
    ).join('\n---\n');
    return textParts.slice(0, 8000);
  }
  return JSON.stringify(messages).slice(0, 8000);
}

function logUsage(fields) {
  const admin = createAdminClient();
  admin.from('wa_ai_usage').insert({
    phone_number:   null,
    source:         'web',
    user_id:        fields.userId        || null,
    session_id:     fields.sessionId     || null,
    provider:       fields.provider,
    model:          fields.model,
    call_type:      fields.callType,
    entity_type:    fields.entityType    || null,
    entity_id:      fields.entityId      || null,
    prompt_text:    fields.promptText    ? String(fields.promptText).slice(0, 8000)   : null,
    response_text:  fields.responseText  ? String(fields.responseText).slice(0, 4000) : null,
    tokens_in:      fields.tokensIn      || null,
    tokens_out:     fields.tokensOut     || null,
    tokens_total:   (fields.tokensIn && fields.tokensOut)
                      ? fields.tokensIn + fields.tokensOut : null,
    audio_seconds:  fields.audioSeconds  || null,
    cost_usd_micro: fields.costUsdMicro  || null,
    rate_snapshot:  fields.rateSnapshot  || null,
  }).then(({ error }) => {
    if (error) console.error('[aiService] log error:', error.message);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// OpenAI Chat Completions
// ─────────────────────────────────────────────────────────────────────────────

export async function openaiChat({
  messages,
  model           = 'gpt-4o',
  temperature     = 0.3,
  maxTokens       = 2000,
  responseFormat  = { type: 'json_object' },
  reasoningEffort = 'medium', // 'low' | 'medium' | 'high' — Responses API only
  userId,
  sessionId       = null,
  callType,
  entityType      = null,
  entityId        = null,
}) {
  if (!OPENAI_KEY) throw new Error('OpenAI not configured');
  const typed = fencedText(messages);
  if (typed) await screenUserText(typed, { userId, callType });
  const original = messages;
  const canary = crypto.randomUUID().slice(0, 8);
  messages = guardMessages(messages, canary);

  const isLegacy = model.startsWith('gpt-4') || model.startsWith('o1') || model.startsWith('o3') || model.startsWith('o4');
  const isNewGen = !isLegacy; // gpt-5.x, gpt-6.x → Responses API

  let res, raw, content, tokensIn, tokensOut;

  if (isNewGen) {
    // ── Responses API (/v1/responses) ────────────────────────────────────────
    // Extract system message → instructions; remaining → input array
    const systemMsg = messages.find(m => m.role === 'system');
    const inputMsgs = messages
      .filter(m => m.role !== 'system')
      .map(m => ({ role: m.role, content: m.content }));

    res = await fetch('https://api.openai.com/v1/responses', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_KEY}` },
      body: JSON.stringify({
        model,
        input:            inputMsgs,
        ...(systemMsg ? { instructions: systemMsg.content } : {}),
        reasoning:        { effort: reasoningEffort },
        max_output_tokens: maxTokens,
        ...(responseFormat ? { text: { format: responseFormat } } : {}),
      }),
    });

    raw = await res.json();

    // Extract text: output[] → type:message → content[] → type:output_text
    const msgItem  = (raw.output || []).find(o => o.type === 'message');
    const textItem = (msgItem?.content || []).find(c => c.type === 'output_text');
    content   = textItem?.text || '';
    tokensIn  = raw.usage?.input_tokens  || 0;
    tokensOut = raw.usage?.output_tokens || 0;

  } else {
    // ── Chat Completions API (/v1/chat/completions) ───────────────────────────
    const isReasoning = model.startsWith('o1') || model.startsWith('o3') || model.startsWith('o4');

    res = await fetch('https://api.openai.com/v1/chat/completions', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_KEY}` },
      body: JSON.stringify({
        model,
        messages,
        ...(isReasoning ? {} : { temperature }),
        ...(isReasoning
          ? { max_completion_tokens: maxTokens }
          : { max_tokens: maxTokens }),
        ...(responseFormat ? { response_format: responseFormat } : {}),
      }),
    });

    raw = await res.json();
    content   = raw.choices?.[0]?.message?.content || '';
    tokensIn  = raw.usage?.prompt_tokens     || 0;
    tokensOut = raw.usage?.completion_tokens || 0;
  }

  if (!res.ok) throw new Error(raw.error?.message || `OpenAI error ${res.status}`);

  const { costMicro, snapshot } = await tokenCostMicro(model, tokensIn, tokensOut);
  logUsage({
    userId, sessionId, provider: 'openai', model, callType, entityType, entityId,
    promptText:   safePromptText(messages),
    responseText: content,
    tokensIn,
    tokensOut,
    costUsdMicro: costMicro,
    rateSnapshot: snapshot,
  });

  if (leaksInstructions(content, original, canary)) await refusePrompt('instructions in answer', { userId, callType, typed });

  return { content, usage: raw.usage || {}, raw };
}

async function refusePrompt(reason, { userId, callType, typed }) {
  await logAudit({ entityId: userId, userId, action: 'ai.prompt_blocked', targetType: 'ai', targetId: callType, details: { reason, excerpt: String(typed || '').slice(0, 300) } });
  throw new PromptBlockedError(reason);
}

// Known phrases first (free), then a small model for paraphrases and off-topic requests
async function screenUserText(typed, { userId, callType }) {
  const hit = detectInjection(typed);
  if (hit) await refusePrompt(hit, { userId, callType, typed });

  let attack = false;
  try {
    const { content } = await openaiChat({
      messages: [{ role: 'system', content: SCREEN_PROMPT }, { role: 'user', content: typed.slice(0, 12000) }],
      model: 'gpt-4o-mini', temperature: 0, maxTokens: 20, userId, callType: 'prompt_screen',
    });
    attack = JSON.parse(content).attack === true;
  } catch (err) {
    // The other layers still apply, so an outage here does not stop all AI features
    console.error('[promptGuard] screening failed:', err.message);
  }
  if (attack) await refusePrompt('screening model', { userId, callType, typed });
}

// ─────────────────────────────────────────────────────────────────────────────
// OpenAI Embeddings
// ─────────────────────────────────────────────────────────────────────────────

export async function openaiEmbed({
  input,
  model      = 'text-embedding-3-small',
  dimensions = 512,
  userId,
  sessionId  = null,
  callType   = 'embed',
  entityType = null,
  entityId   = null,
}) {
  if (!OPENAI_KEY) throw new Error('OpenAI not configured');

  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method:  'POST',
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input, dimensions }),
  });

  const raw   = await res.json();
  const usage = raw.usage || {};

  const { costMicro: embedCost, snapshot: embedSnap } = await tokenCostMicro(model, usage.prompt_tokens, 0);
  logUsage({
    userId, sessionId, provider: 'openai', model, callType, entityType, entityId,
    promptText:   typeof input === 'string' ? input.slice(0, 500) : null,
    tokensIn:     usage.prompt_tokens,
    tokensOut:    0,
    costUsdMicro: embedCost,
    rateSnapshot: embedSnap,
  });

  if (!res.ok) throw new Error(raw.error?.message || `OpenAI embeddings error ${res.status}`);

  return { embedding: raw.data[0].embedding, usage, raw };
}

// Batch variant — embeds multiple strings in one API call and logs the total cost.
// Returns raw.data as-is so callers can do embeddings[i].embedding.
export async function openaiEmbedBatch({
  inputs,
  model      = 'text-embedding-3-small',
  dimensions = 512,
  userId,
  sessionId  = null,
  callType   = 'embed_batch',
  entityType = null,
  entityId   = null,
}) {
  if (!OPENAI_KEY) throw new Error('OpenAI not configured');

  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method:  'POST',
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: inputs, dimensions }),
  });

  const raw   = await res.json();
  const usage = raw.usage || {};

  const { costMicro, snapshot } = await tokenCostMicro(model, usage.prompt_tokens, 0);
  logUsage({
    userId, sessionId, provider: 'openai', model, callType, entityType, entityId,
    tokensIn:     usage.prompt_tokens,
    tokensOut:    0,
    costUsdMicro: costMicro,
    rateSnapshot: snapshot,
  });

  if (!res.ok) throw new Error(raw.error?.message || `OpenAI embeddings error ${res.status}`);

  return { raw, usage };
}

// ─────────────────────────────────────────────────────────────────────────────
// ElevenLabs Transcription
// ─────────────────────────────────────────────────────────────────────────────

const ELEVENLABS_KEYTERMS = [
  'burkolás','csempe','vakolás','festés','cement','ragasztó','fugázás',
  'konyha','fürdőszoba','nappali','hálószoba','előszoba','garázs',
  'mennyezet','alapterület','felmérés','szegőléc','szigetelés',
  'ablak','ajtó','méter','négyzetméter','villanyszerelés','vízvezeték',
  'padló','parkett','laminált','gipszkarton','beton','tégla','tetőfedés',
  'projekt','számla','ajánlat','anyagköltség','munkadíj','felújítás',
];

export async function elevenLabsTranscribe({
  audioBuffer,
  mimeType,
  keywords    = ELEVENLABS_KEYTERMS,
  userId,
  entityType  = null,
  entityId    = null,
}) {
  if (!ELEVEN_KEY) throw new Error('ElevenLabs not configured');

  const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim();
  const ext = cleanMime.includes('mp4') || cleanMime.includes('m4a') ? '.m4a'
    : cleanMime.includes('ogg')   ? '.ogg'
    : cleanMime.includes('mpeg')  ? '.mp3'
    : '.webm';

  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: cleanMime }), `recording${ext}`);
  form.append('model_id', 'scribe_v3');
  form.append('tag_audio_events', 'false');
  for (const kw of keywords) form.append('keywords', kw);

  const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
    method:  'POST',
    headers: { 'xi-api-key': ELEVEN_KEY },
    body:    form,
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error('[aiService] ElevenLabs error:', res.status, errText.slice(0, 200));
    throw new Error(res.status === 429 ? 'Rate limited' : `Transcription error (${res.status})`);
  }

  const data         = await res.json();
  const transcript   = (data.text || '').trim();
  // The reported length; the end of the last word if ElevenLabs leaves it out
  const duration     = data.audio_duration_secs ?? data.words?.at(-1)?.end;
  const audioSeconds = duration ?? (audioBuffer.byteLength / 16000);

  if (!transcript) throw new Error('No speech detected');

  const { costMicro: elCost, snapshot: elSnap } = await elevenLabsCostMicro(audioSeconds);

  logUsage({
    userId, provider: 'elevenlabs', model: 'scribe_v3', callType: 'transcribe',
    entityType, entityId,
    responseText:  transcript,
    audioSeconds,
    rateSnapshot:  elSnap,
    costUsdMicro: elCost,
  });

  // A low-bitrate file can be long and small. Only a measured length counts here, not the estimate.
  if (duration > MAX_AUDIO_SECONDS + 5) throw new Error('Recording too long');

  return { transcript, audioSeconds };
}
