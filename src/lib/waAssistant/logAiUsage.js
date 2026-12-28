import { tokenCost, speechCost } from '@/lib/aiRates';
import { recordAiUsage } from '@/lib/aiUsageLog';

export async function logOpenAiUsage({ phoneNumber, userId, model, callType, usage }) {
  if (!usage) return;
  const tokensIn = usage.prompt_tokens || 0;
  const tokensOut = usage.completion_tokens || 0;
  const cached = usage.prompt_tokens_details?.cached_tokens || 0;
  const { costMicro, snapshot } = await tokenCost(model, { tokensIn, tokensOut, cached });
  await recordAiUsage({
    source: 'whatsapp', phoneNumber, userId, model, callType, tokensIn, tokensOut,
    costUsdMicro: costMicro, rateSnapshot: snapshot,
  });
}

// These callers still use Chat Completions; move them to aiService before WhatsApp comes back
const MODEL_BY_CALL = { classify_image: 'gpt-4o', invoice_ocr: 'gpt-4o', intent: 'gpt-4o-mini' };

export async function resolveModel(callType) {
  return MODEL_BY_CALL[callType] || 'gpt-4o-mini';
}

export async function logElevenLabsUsage({ phoneNumber, userId, audioSeconds }) {
  const { costMicro, snapshot } = await speechCost(audioSeconds);
  await recordAiUsage({
    source: 'whatsapp', phoneNumber, userId, provider: 'elevenlabs', model: 'scribe_v2', callType: 'transcribe',
    audioSeconds, costUsdMicro: costMicro, rateSnapshot: snapshot,
  });
}
