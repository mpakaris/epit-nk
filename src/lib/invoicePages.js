// Browser side of multi-photo invoices: analysis and joining pages into one picture.
import { prepareForOcr } from '@/lib/mediaGate';
import { apiFetch } from '@/lib/apiFetch';

const PAGE_WIDTH = 1200;

const post = (url, body) => apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Form fields taken from one analysed invoice */
export function invoiceFields(data) {
  if (!data) return {};
  const fields = {};
  if (data.lineItems?.length) {
    const currency = data.currency || 'HUF';
    Object.assign(fields, { aiLineItems: data.lineItems, aiTotal: data.grandTotal || 0, aiCurrency: currency, foreignCurrency: currency !== 'HUF' });
    if (data.grandTotal > 0 && currency === 'HUF') fields.valueHuf = String(Math.round(data.grandTotal));
    const names = data.lineItems.map(i => i.name).filter(Boolean).slice(0, 3).join(', ');
    if (names) fields.descriptionSuggestion = fields.description = names;
  }
  for (const key of ['invoiceNumber', 'kelteDatum', 'teljesitesDatum', 'fizetesiDatum', 'paymentType']) {
    if (data[key]) fields[key] = data[key];
  }
  return fields;
}

/**
 * @param {File[]} files photos, in the order taken
 * @param {'auto'|'one'|'each'} mode whether the photos are one invoice, several, or unknown
 * @param {boolean} useAi false without the AI tier: the photos are only grouped
 * @returns {{ groups: { files: File[], fields: object }[], error: string|null }}
 */
export async function analyzeInvoicePages(files, mode, useAi) {
  const byHand = () => ({ error: null, groups: mode === 'each' ? files.map(f => ({ files: [f], fields: {} })) : [{ files, fields: {} }] });
  if (!useAi) return byHand();

  try {
    const prepared = await Promise.all(files.map(prepareForOcr));
    if (prepared.some(p => !p)) return byHand();
    const res = await post('/api/invoice-ai', { images: prepared.map(p => p.dataUrl), mode });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.invoices) return { ...byHand(), error: body.error || null };

    const groups = await Promise.all(body.invoices.map(async (invoice) => {
      const fields = invoiceFields(invoice);
      // Second reader for the total, when the model could not find one
      if (!fields.valueHuf && !fields.foreignCurrency) {
        const ocr = await post('/api/ocr', { imageUrl: prepared[invoice.pages.at(-1) - 1].dataUrl }).then(r => r.json()).catch(() => null);
        if (ocr?.suggestedValue > 0) Object.assign(fields, { valueHuf: String(ocr.suggestedValue), ocrValue: ocr.suggestedValue });
      }
      return { files: invoice.pages.map(p => files[p - 1]), fields };
    }));
    return { groups, error: null };
  } catch {
    return byHand();
  }
}

const loadImage = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
  img.src = url;
});

/**
 * Joins the pages of one invoice into one tall JPEG, because an invoice stores one picture.
 * Keeps the width, so a long receipt stays readable. A single page is returned unchanged.
 * Do not run the result through processMediaFile, which would shrink its width.
 */
export async function stitchPages(files) {
  if (files.length === 1) return files[0];
  const images = await Promise.all(files.map(loadImage));
  const width = Math.min(PAGE_WIDTH, Math.max(...images.map(i => i.naturalWidth)));
  const heights = images.map(i => Math.round(i.naturalHeight * width / i.naturalWidth));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = heights.reduce((a, b) => a + b, 0);
  const ctx = canvas.getContext('2d');
  images.reduce((y, img, i) => { ctx.drawImage(img, 0, y, width, heights[i]); return y + heights[i]; }, 0);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.75));
  canvas.width = 0;
  if (!blob) throw new Error('stitch');
  return new File([blob], 'invoice.jpg', { type: 'image/jpeg' });
}
