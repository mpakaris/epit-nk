// Tracks running uploads so that one place (components/feedback/UploadStatus) can show
// "uploading" and then "done". Nested and parallel calls count as one upload.
// Failures are not shown here: apiFetch or the screen already reports them.

export const SETTLE_DELAY = 500; // queued files start one after another

let active = 0;
let failed = false;
let phase = 'idle'; // 'idle' | 'uploading' | 'done'
let timer = null;
const listeners = new Set();

function setPhase(next) {
  if (phase === next) return;
  phase = next;
  listeners.forEach(listener => listener());
}

export const getUploadPhase = () => phase;
export const dismissUploadStatus = () => setPhase('idle');
export function subscribeUploads(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For an upload that answers 200 although some files were refused. */
export const markUploadFailed = () => { failed = true; };

export async function trackUpload(task) {
  clearTimeout(timer);
  if (phase !== 'uploading') failed = false;
  active += 1;
  setPhase('uploading');
  try {
    const result = await task();
    if (result?.ok === false) failed = true; // a fetch Response
    return result;
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    active -= 1;
    if (active === 0) timer = setTimeout(() => setPhase(failed ? 'idle' : 'done'), SETTLE_DELAY);
  }
}

/** For save flows that only sometimes carry a file. */
export const trackUploadIf = (hasFiles, task) => (hasFiles ? trackUpload(task) : task());
