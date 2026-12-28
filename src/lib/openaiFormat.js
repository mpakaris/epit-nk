// Callers write chat-style messages; the Responses API names the parts differently.
function part(p, role) {
  if (p.type === 'text') return { type: role === 'assistant' ? 'output_text' : 'input_text', text: p.text };
  if (p.type === 'image_url') {
    return { type: 'input_image', image_url: p.image_url.url, detail: p.image_url.detail || 'auto' };
  }
  return p; // input_file and the like are already in the right shape
}

const textOf = m => Array.isArray(m.content) ? m.content.map(p => p.text || '').join(' ') : String(m.content ?? '');

/** The request body for /v1/responses. */
export function responsesBody({ messages, model, maxTokens, responseFormat, reasoningEffort }) {
  const system = messages.find(m => m.role === 'system');
  const input = messages.filter(m => m !== system).map(m => ({
    role: m.role,
    content: Array.isArray(m.content) ? m.content.map(p => part(p, m.role)) : m.content,
  }));
  // JSON mode is refused unless the input itself says "json"
  if (responseFormat?.type === 'json_object' && !messages.some(m => m !== system && /json/i.test(textOf(m)))) {
    input.push({ role: 'user', content: 'Answer in JSON.' });
  }
  const format = responseFormat?.type === 'json_schema' && responseFormat.json_schema
    ? { type: 'json_schema', ...responseFormat.json_schema }
    : responseFormat;
  return {
    model,
    input,
    ...(system ? { instructions: system.content } : {}),
    reasoning: { effort: reasoningEffort },
    max_output_tokens: maxTokens,
    ...(format ? { text: { format } } : {}),
  };
}

/** The answer text and the token counts of a response. */
export function readResponse(raw) {
  const message = (raw.output || []).find(o => o.type === 'message');
  const usage = raw.usage || {};
  return {
    content:    (message?.content || []).find(c => c.type === 'output_text')?.text || '',
    tokensIn:   usage.input_tokens  || 0,
    tokensOut:  usage.output_tokens || 0,
    cached:     usage.input_tokens_details?.cached_tokens || 0,
    cacheWrite: usage.input_tokens_details?.cache_write_tokens || 0,
  };
}
