/**
 * Document text extraction for uploaded contractor quotes.
 * Handles: digital PDF, scanned PDF, DOCX/DOC, and images (JPG/PNG/WebP/HEIC).
 *
 * OCR path:
 *   - Images      → gpt-4.1-mini vision (Chat Completions)
 *   - Scanned PDF → gpt-5.2 Responses API (input_file, supports PDF natively)
 */

import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { resolve } from 'path';
import sharp from 'sharp';
import { GUARD_RULE } from './promptGuard';

GlobalWorkerOptions.workerSrc = resolve(
  process.cwd(),
  'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
);

const OPENAI_KEY    = process.env.OPEN_AI_OCR_KEY;
const OCR_MODEL     = 'gpt-4.1-mini';   // Chat Completions — vision, cheap
const PDF_OCR_MODEL = 'gpt-5.2';        // Responses API — supports input_file (PDF)
const MAX_IMAGE_PX  = 2000;             // resize large images before sending to OCR

const OCR_PROMPT =
  'Olvasd ki az összes szöveget ebből a magyar árajánlatból. ' +
  'Pontosan add vissza a szöveget — semmit ne hagyd ki, semmit ne értelmezz át. ' +
  'Ha kézírás is van, azt is próbáld elolvasni.';

// ─── Digital PDF ─────────────────────────────────────────────────────────────

async function extractPdfText(buffer) {
  const pdf = await getDocument({ data: new Uint8Array(buffer) }).promise;
  const parts = [];
  for (let i = 1; i <= Math.min(pdf.numPages, 15); i++) {
    const page    = await pdf.getPage(i);
    const content = await page.getTextContent();
    const text    = content.items.map(item => item.str).join(' ').trim();
    if (text) parts.push(text);
  }
  return parts.join('\n\n') || null;
}

// ─── DOCX / DOC ──────────────────────────────────────────────────────────────

async function extractDocxText(buffer) {
  const mammoth = (await import('mammoth')).default;
  const result  = await mammoth.extractRawText({ buffer });
  return result.value?.trim() || null;
}

// ─── Image OCR (gpt-4.1-mini vision) ─────────────────────────────────────────

async function ocrImage(buffer, mimeType) {
  // Resize to keep within model token limits and reduce cost
  const resized = await sharp(buffer)
    .rotate()  // respect EXIF orientation
    .resize(MAX_IMAGE_PX, MAX_IMAGE_PX, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();

  const base64 = resized.toString('base64');

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_KEY}` },
    body: JSON.stringify({
      model:      OCR_MODEL,
      max_tokens: 4000,
      messages:   [{ role: 'system', content: GUARD_RULE }, {
        role:    'user',
        content: [
          { type: 'text',      text: OCR_PROMPT },
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}`, detail: 'high' } },
        ],
      }],
    }),
  });

  const raw = await res.json();
  if (!res.ok) throw new Error(raw.error?.message || `Image OCR error ${res.status}`);
  return raw.choices?.[0]?.message?.content?.trim() || null;
}

// ─── Scanned PDF OCR (gpt-5.2 Responses API, input_file) ─────────────────────

async function ocrScannedPdf(buffer) {
  const base64 = buffer.toString('base64');

  const res = await fetch('https://api.openai.com/v1/responses', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_KEY}` },
    body: JSON.stringify({
      model:             PDF_OCR_MODEL,
      max_output_tokens: 4000,
      instructions:      GUARD_RULE,
      input: [{
        role:    'user',
        content: [
          { type: 'input_file', filename: 'quote.pdf', file_data: `data:application/pdf;base64,${base64}` },
          { type: 'input_text', text: OCR_PROMPT },
        ],
      }],
    }),
  });

  const raw     = await res.json();
  if (!res.ok)  throw new Error(raw.error?.message || `Scanned PDF OCR error ${res.status}`);
  const msgItem  = (raw.output || []).find(o => o.type === 'message');
  const textItem = (msgItem?.content || []).find(c => c.type === 'output_text');
  return textItem?.text?.trim() || null;
}

// The library's own message is for the log: it is English and means nothing to the user
function failed(format, error, err) {
  console.error('[documentExtract]', format, err.message);
  return { text: null, format, error };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Extract text from an uploaded document buffer.
 *
 * @param {Buffer}  buffer
 * @param {string}  mimeType  - MIME type from the browser upload
 * @param {string}  fileName  - Original file name (used for extension fallback)
 * @returns {Promise<{ text: string|null, format: string, error?: string }>}
 *   format: 'pdf_digital' | 'pdf_scanned' | 'docx' | 'image'
 */
export async function extractDocumentText(buffer, mimeType, fileName) {
  const name = (fileName || '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();

  const isPdf  = mime === 'application/pdf'   || name.endsWith('.pdf');
  const isDocx = mime.includes('wordprocessingml') || mime === 'application/msword'
              || name.endsWith('.docx') || name.endsWith('.doc');
  const isImg  = mime.startsWith('image/')
              || /\.(jpg|jpeg|png|webp|heic|heif|gif)$/.test(name);

  // ── PDF ──
  if (isPdf) {
    let text = null;
    try { text = await extractPdfText(buffer); } catch { /* fall through */ }

    if (text && text.trim().length > 50) {
      return { text, format: 'pdf_digital' };
    }

    // Sparse or empty text → assume scanned
    try {
      text = await ocrScannedPdf(buffer);
      if (!text) return { text: null, format: 'pdf_scanned', error: 'A szkennelt PDF-ből nem sikerült szöveget kiolvasni.' };
      return { text, format: 'pdf_scanned' };
    } catch (err) {
      return failed('pdf_scanned', 'A PDF nem olvasható. Lehet, hogy sérült.', err);
    }
  }

  // ── DOCX / DOC ──
  if (isDocx) {
    try {
      const text = await extractDocxText(buffer);
      if (!text) return { text: null, format: 'docx', error: 'A Word fájlból nem sikerült szöveget kinyerni.' };
      return { text, format: 'docx' };
    } catch (err) {
      return failed('docx', 'A Word fájl nem olvasható. Mentsd el .docx formátumban, és próbáld újra.', err);
    }
  }

  // ── Image (JPG / PNG / WebP / HEIC) ──
  if (isImg) {
    try {
      const text = await ocrImage(buffer, mime);
      if (!text) return { text: null, format: 'image', error: 'A képből nem sikerült szöveget kiolvasni.' };
      return { text, format: 'image' };
    } catch (err) {
      return failed('image', 'A kép nem olvasható. Tölts fel JPG vagy PNG képet.', err);
    }
  }

  return { text: null, format: 'unknown', error: 'Nem támogatott fájlformátum. Elfogadott formátumok: PDF, Word, JPG, PNG, WebP.' };
}
