// Dictation is capped at 90 seconds. The recorders stop there; the server refuses a longer file.
export const MAX_AUDIO_SECONDS = 90;
// 90 s of browser audio is at most about 2.2 MB
export const MAX_AUDIO_BYTES = 3 * 1024 * 1024;
