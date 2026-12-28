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
import { MODELS } from './aiModels';
import { tokenCost, speechCost } from './aiRates';
import { recordAiUsage } from './aiUsageLog';
import { responsesBody, readResponse } from './openaiFormat';

const OPENAI_KEY  = process.env.OPEN_AI_OCR_KEY;
const ELEVEN_KEY  = process.env.ELEVEN_LABS_SPEECH_TO_TEXT_API_KEY;

// Files and images are not stored with the prompt
function safePromptText(messages) {
  const binary = messages.some(m => Array.isArray(m.content) && m.content.some(c => c.type !== 'text'));
  if (!binary) return JSON.stringify(messages).slice(0, 8000);
  return messages.map(m => Array.isArray(m.content)
    ? m.content.map(c => c.type === 'text' ? c.text : `[${c.type}]`).join(' ')
    : m.content).join('\n---\n').slice(0, 8000);
}

/** Calls OpenAI. A call that fails is recorded too, with no cost, and thrown on. */
async function post(path, body, log) {
  try {
    const res = await fetch(`https://api.openai.com/v1/${path}`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_KEY}` },
      body: JSON.stringify(body),
    });
    const raw = await res.json();
    if (!res.ok) throw new Error(raw.error?.message || `OpenAI error ${res.status}`);
    return raw;
  } catch (err) {
    await recordAiUsage({ ...log, model: body.model, responseText: `ERROR: ${err.message}`, costUsdMicro: 0 });
    throw err;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// OpenAI text and vision (Responses API)
// ─────────────────────────────────────────────────────────────────────────────

export async function openaiChat({
  messages,
  model           = MODELS.small,
  maxTokens       = 2000,
  responseFormat  = { type: 'json_object' },
  // The small model answers without thinking; reasoning tokens would eat its output limit
  reasoningEffort = model === MODELS.small ? 'none' : 'medium',
  userId,
  sessionId       = null,
  callType,
  entityType      = null,
  entityId        = null,
  guarded         = true, // false only for the screen, which has its own instructions
}) {
  if (!OPENAI_KEY) throw new Error('OpenAI not configured');
  const typed = fencedText(messages);
  if (typed) await screenUserText(typed, { userId, callType });
  const original = messages;
  const canary = crypto.randomUUID().slice(0, 8);
  if (guarded) messages = guardMessages(messages, canary);

  const log = { userId, sessionId, callType, entityType, entityId, promptText: safePromptText(messages) };
  const raw = await post('responses', responsesBody({ messages, model, maxTokens, responseFormat, reasoningEffort }), log);
  const { content, tokensIn, tokensOut, cached, cacheWrite } = readResponse(raw);

  const { costMicro, snapshot } = await tokenCost(model, { tokensIn, tokensOut, cached, cacheWrite });
  await recordAiUsage({
    ...log, model, responseText: content, tokensIn, tokensOut,
    costUsdMicro: costMicro, rateSnapshot: snapshot,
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
      model: MODELS.small, maxTokens: 20, userId, callType: 'prompt_screen', guarded: false,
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

async function embeddings(input, { model, dimensions, ...log }) {
  if (!OPENAI_KEY) throw new Error('OpenAI not configured');
  const raw = await post('embeddings', { model, input, dimensions }, log);
  const tokensIn = raw.usage?.prompt_tokens || 0;
  const { costMicro, snapshot } = await tokenCost(model, { tokensIn });
  await recordAiUsage({ ...log, model, tokensIn, tokensOut: 0, costUsdMicro: costMicro, rateSnapshot: snapshot });
  return { raw, usage: raw.usage || {} };
}

export async function openaiEmbed({
  input, model = MODELS.embed, dimensions = 512,
  userId, sessionId = null, callType = 'embed', entityType = null, entityId = null,
}) {
  const { raw, usage } = await embeddings(input, {
    model, dimensions, userId, sessionId, callType, entityType, entityId,
    promptText: typeof input === 'string' ? input.slice(0, 500) : null,
  });
  return { embedding: raw.data[0].embedding, usage, raw };
}

// Several strings in one call. Returns raw.data as-is so callers can do data[i].embedding.
export async function openaiEmbedBatch({
  inputs, model = MODELS.embed, dimensions = 512,
  userId, sessionId = null, callType = 'embed_batch', entityType = null, entityId = null,
}) {
  return embeddings(inputs, { model, dimensions, userId, sessionId, callType, entityType, entityId });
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
  keyterms    = ELEVENLABS_KEYTERMS,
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
  form.append('model_id', MODELS.speech);
  form.append('tag_audio_events', 'false');
  for (const term of keyterms) form.append('keyterms', term);

  const log = { userId, provider: 'elevenlabs', model: MODELS.speech, callType: 'transcribe', entityType, entityId };
  const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
    method:  'POST',
    headers: { 'xi-api-key': ELEVEN_KEY },
    body:    form,
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error('[aiService] ElevenLabs error:', res.status, errText.slice(0, 200));
    await recordAiUsage({ ...log, responseText: `ERROR: ${res.status}`, costUsdMicro: 0 });
    throw new Error(res.status === 429 ? 'Rate limited' : `Transcription error (${res.status})`);
  }

  const data         = await res.json();
  const transcript   = (data.text || '').trim();
  // The reported length; the end of the last word if ElevenLabs leaves it out
  const duration     = data.audio_duration_secs ?? data.words?.at(-1)?.end;
  const audioSeconds = duration ?? (audioBuffer.byteLength / 16000);

  // Recorded before any refusal: a silent recording is billed too
  const { costMicro, snapshot } = await speechCost(audioSeconds, { keyterms: keyterms.length > 0 });
  await recordAiUsage({
    ...log, responseText: transcript, audioSeconds, rateSnapshot: snapshot, costUsdMicro: costMicro,
  });

  if (!transcript) throw new Error('No speech detected');

  // A low-bitrate file can be long and small. Only a measured length counts here, not the estimate.
  if (duration > MAX_AUDIO_SECONDS + 5) throw new Error('Recording too long');

  return { transcript, audioSeconds };
}
