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

const OPENAI_KEY  = process.env.OPEN_AI_OCR_KEY;
const ELEVEN_KEY  = process.env.ELEVEN_LABS_SPEECH_TO_TEXT_API_KEY;

// USD per token — fallback defaults (kept in sync with wa_ai_rates table)
const RATES = {
  'gpt-4o':                { in: 2.5e-6,   out: 10e-6   },
  'gpt-4o-mini':           { in: 0.15e-6,  out: 0.6e-6  },
  'text-embedding-3-small':{ in: 0.02e-6,  out: 0       },
  'elevenlabs-scribe_v2':  { sec: 6.11e-5 },
};

function tokenCostMicro(model, tokensIn, tokensOut) {
  const r = RATES[model] || RATES['gpt-4o'];
  return Math.round(((tokensIn || 0) * r.in + (tokensOut || 0) * (r.out || 0)) * 1_000_000);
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
  userId,
  callType,
  entityType      = null,
  entityId        = null,
}) {
  if (!OPENAI_KEY) throw new Error('OpenAI not configured');

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_KEY}` },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(responseFormat ? { response_format: responseFormat } : {}),
    }),
  });

  const raw     = await res.json();
  const content = raw.choices?.[0]?.message?.content || '';
  const usage   = raw.usage || {};

  logUsage({
    userId, provider: 'openai', model, callType, entityType, entityId,
    promptText:   safePromptText(messages),
    responseText: content,
    tokensIn:     usage.prompt_tokens,
    tokensOut:    usage.completion_tokens,
    costUsdMicro: tokenCostMicro(model, usage.prompt_tokens, usage.completion_tokens),
  });

  if (!res.ok) throw new Error(raw.error?.message || `OpenAI error ${res.status}`);

  return { content, usage, raw };
}

// ─────────────────────────────────────────────────────────────────────────────
// OpenAI Embeddings
// ─────────────────────────────────────────────────────────────────────────────

export async function openaiEmbed({
  input,
  model      = 'text-embedding-3-small',
  dimensions = 512,
  userId,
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

  logUsage({
    userId, provider: 'openai', model, callType, entityType, entityId,
    promptText:   typeof input === 'string' ? input.slice(0, 500) : null,
    tokensIn:     usage.prompt_tokens,
    tokensOut:    0,
    costUsdMicro: tokenCostMicro(model, usage.prompt_tokens, 0),
  });

  if (!res.ok) throw new Error(raw.error?.message || `OpenAI embeddings error ${res.status}`);

  return { embedding: raw.data[0].embedding, usage, raw };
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
  form.append('model_id', 'scribe_v2');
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
  const audioSeconds = data.audio_duration_seconds ?? (audioBuffer.byteLength / 16000);

  if (!transcript) throw new Error('No speech detected');

  const costUsdMicro = Math.round(audioSeconds * RATES['elevenlabs-scribe_v2'].sec * 1_000_000);

  logUsage({
    userId, provider: 'elevenlabs', model: 'scribe_v2', callType: 'transcribe',
    entityType, entityId,
    responseText:  transcript,
    audioSeconds,
    costUsdMicro,
  });

  return { transcript, audioSeconds };
}
