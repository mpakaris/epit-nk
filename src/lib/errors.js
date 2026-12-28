// One vocabulary for failures. Used by apiFetch and the feedback layer (docs/design/feedback.md).

export const ERROR_KINDS = ['offline', 'network', 'timeout', 'server', 'auth', 'forbidden', 'ownerOnly', 'offerClosed', 'notfound', 'toolarge', 'busy', 'readonly', 'frozen', 'rejected'];

export class AppError extends Error {
  constructor(kind, { message, status = 0, code, body } = {}) {
    super(message || kind);
    this.name = 'AppError';
    this.kind = kind;
    this.status = status;
    this.body = body;
    this.code = code || (kind === 'readonly' ? 'READ_ONLY' : body?.code);
  }
}

export function kindOf(status, body) {
  if (body?.read_only) return 'readonly';
  if (/^collective_(frozen|not_activated|deleted)$/.test(body?.error || '')) return 'frozen';
  if (status === 401) return 'auth';
  if (body?.code === 'OWNER_ONLY') return 'ownerOnly';
  if (body?.code === 'OFFER_CLOSED') return 'offerClosed';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notfound';
  if (status === 408 || status === 504) return 'timeout';
  if (status === 413) return 'toolarge';
  if (status === 429) return 'busy';
  if (status >= 500) return 'server';
  return 'rejected';
}

export function kindOfThrown(err, online = true) {
  if (err?.name === 'TimeoutError') return 'timeout';
  return online ? 'network' : 'offline';
}

// Many routes answer a crash with the database's own English text. Ours are written in Hungarian.
export function isRawServerError(status, body) {
  return status >= 500 && typeof body?.error === 'string' && !/[áéíóöőúüű]/i.test(body.error);
}

// The server's own sentence, if it is one: slugs such as "too_many_members" and server
// failures are not for people to read.
export function readableServerMessage(status, body) {
  const text = body?.error;
  if (status >= 500 || typeof text !== 'string' || !/\s/.test(text.trim())) return null;
  return text;
}
