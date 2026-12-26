// Connects code that cannot render (apiFetch, lib) with the FeedbackProvider that can.

import { crashText } from '@/lib/crashText';

let listener = null;
// Pages without the provider (portal, pre-check, login) still get a sentence, not a key.
let translate = () => crashText().body;
let openDialogs = 0;

export const FALLBACK_DELAY = 400;

export function connectFeedback(onFailure, translator) {
  listener = onFailure;
  translate = translator;
  return () => { if (listener === onFailure) listener = null; };
}

export const errorText = kind => translate(kind);

// Every error or warning dialog registers itself while it is open.
export function dialogOpened() {
  openDialogs += 1;
  return () => { openDialogs -= 1; };
}

// The standard dialog, only when the screen does not show its own message in the meantime.
export function reportFailure(error, delay = FALLBACK_DELAY) {
  if (!listener) return;
  setTimeout(() => { if (openDialogs === 0) listener?.(error); }, delay);
}
