// What may be uploaded to a survey or quote, checked on the server.
// The declared type decides how a file is counted and stored, so only known types are accepted.

export const MAX_DOC_BYTES = 20 * 1024 * 1024; // PDFs and office files
const MAX_DOCS_PER_DOCUMENT = 100;             // safety ceiling, all tiers

const IMAGE_EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', gif: 'image/gif', avif: 'image/avif' };
const VIDEO_EXT = { mp4: 'video/mp4', m4v: 'video/x-m4v', mov: 'video/quicktime', webm: 'video/webm', avi: 'video/x-msvideo', '3gp': 'video/3gpp' };
const DOC_EXT = {
  pdf: 'application/pdf', doc: 'application/msword', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const KINDS = [['image', IMAGE_EXT], ['video', VIDEO_EXT], ['document', DOC_EXT]];

/** @returns {{ kind: 'image'|'video'|'document', mime: string }|null} */
export function fileType(file) {
  let mime = String(file?.type || '').toLowerCase();
  if (mime === 'image/jpg') mime = 'image/jpeg';
  // Some phones send no type for HEIC photos
  if (!mime || mime === 'application/octet-stream') {
    const ext = String(file?.name || '').split('.').pop().toLowerCase();
    mime = IMAGE_EXT[ext] || VIDEO_EXT[ext] || DOC_EXT[ext] || '';
  }
  const found = KINDS.find(([, types]) => Object.values(types).includes(mime));
  return found ? { kind: found[0], mime } : null;
}

const block = (status, error) => ({ status, error });

/**
 * @param {object} p
 * @param {object} p.limits     - from getMediaLimits()
 * @param {File[]} p.files      - the incoming files
 * @param {string[]} p.existing - mime types already on the whole document
 * @param {string[]} p.section  - mime types already on the target section; empty for document-level
 * @param {boolean} p.hasSection
 * @returns {{status:number, error:string}|null}
 */
export function uploadBlock({ limits, files, existing, section, hasSection }) {
  const types = files.map(fileType);
  const bad = files.find((_, i) => !types[i]);
  if (bad) return block(400, `"${bad.name}" nem támogatott formátum`);

  const count = (list, kind) => list.filter(mime => fileType({ type: mime })?.kind === kind).length;
  const incoming = kind => types.filter(t => t.kind === kind).length;
  const photos = incoming('image');
  const videos = incoming('video');
  const docs = incoming('document');

  if (photos) {
    if (limits.maxPhotosPerDocument === 0)
      return block(403, 'Fotó feltöltés Alap vagy Prémium csomagban érhető el.');
    if (hasSection && count(section, 'image') + photos > limits.maxPhotosPerSection)
      return block(403, `Szekciónként legfeljebb ${limits.maxPhotosPerSection} fotó tölthető fel.`);
    if (count(existing, 'image') + photos > limits.maxPhotosPerDocument)
      return block(403, `Dokumentumonként legfeljebb ${limits.maxPhotosPerDocument} fotó tölthető fel.`);
  }
  if (videos) {
    if (limits.maxVideos === 0) return block(403, 'Videó feltöltés csak Prémium csomagban elérhető.');
    if (count(existing, 'video') + videos > limits.maxVideos)
      return block(403, `Dokumentumonként legfeljebb ${limits.maxVideos} videó tölthető fel.`);
  }
  if (docs && count(existing, 'document') + docs > MAX_DOCS_PER_DOCUMENT)
    return block(403, `Dokumentumonként legfeljebb ${MAX_DOCS_PER_DOCUMENT} fájl tölthető fel.`);

  for (let i = 0; i < files.length; i++) {
    const mb = types[i].kind === 'image' ? limits.maxPhotoInputMB : types[i].kind === 'video' ? limits.maxVideoSizeMB : null;
    const max = mb === null ? MAX_DOC_BYTES : mb * 1024 * 1024;
    if (files[i].size > max) return block(400, `"${files[i].name}" túl nagy (max ${Math.round(max / 1024 / 1024)} MB)`);
  }
  return null;
}
