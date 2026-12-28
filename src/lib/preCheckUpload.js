// Sends a client's photos and videos one request at a time: the host refuses a request over 4.5 MB.
import { processMediaFile } from '@/lib/mediaGate';

export const MAX_REQUEST_BYTES = 4 * 1024 * 1024;

/** A photo is shrunk before sending; a file that is still too large gets a message instead. */
export async function prepareForRequest(file) {
  let ready = file;
  try { ready = await processMediaFile(file); }
  catch { /* a format this browser cannot shrink, or over the input limit: the size check below decides */ }
  if (ready.size > MAX_REQUEST_BYTES) {
    return { error: `„${file.name}” túl nagy. Legfeljebb ${MAX_REQUEST_BYTES / 1024 / 1024} MB küldhető (rövidebb videót válassz).` };
  }
  return { file: ready };
}
