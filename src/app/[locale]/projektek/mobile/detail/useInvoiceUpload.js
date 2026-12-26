'use client';

import { markUploadFailed, trackUploadIf } from '@/lib/uploadStatus';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { apiFetch } from '@/lib/apiFetch';
import { processMediaFile, prepareForOcr } from '@/lib/mediaGate';
import { MAX_INVOICE_PAGES } from '@/lib/invoiceGroups';
import { analyzeInvoicePages, stitchPages } from '@/lib/invoicePages';

/**
 * The invoices being added: photos waiting for analysis, one item per invoice, and saving them.
 * State lives as long as the sheet that uses it.
 */
export default function useInvoiceUpload({ projectId, mode, hasPremium, guardReadOnly, onError, onDone }) {
  const tProj2 = useTranslations('projects');
  const { createInvoice, uploadInvoiceImage } = useApp();
  const [invoiceItems, setInvoiceItems] = useState([]);
  const [invoicePages, setInvoicePages] = useState([]); // photos waiting for analysis
  const [pagesBusy, setPagesBusy] = useState(false);
  const [pagesSeparate, setPagesSeparate] = useState(false);
  const [savingInvoices, setSavingInvoices] = useState(false);

  const newInvoiceItem = (overrides = {}) => ({
    localId: `${Date.now()}_${Math.random().toString(36).slice(2)}`,
    file: null, previewUrl: null, status: 'ready',
    valueHuf: '', category: 'material', description: '',
    roomId: '', foreignCurrency: false, ocrValue: null,
    aiLineItems: null, aiTotal: null, aiCurrency: 'HUF', descriptionSuggestion: '',
    // line-item fields (manual entry only)
    qty: 1, unit: 'db', unitPrice: '',
    // invoice metadata
    invoiceNumber: '', kelteDatum: '', teljesitesDatum: '', fizetesiDatum: '', paymentType: '',
    ...overrides,
  });

  const updateInvoiceItem = (localId, changes) =>
    setInvoiceItems(prev => prev.map(i => i.localId === localId ? { ...i, ...changes } : i));

  const removeInvoiceItem = (localId) => {
    setInvoiceItems(prev => {
      const item = prev.find(i => i.localId === localId);
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      return prev.filter(i => i.localId !== localId);
    });
  };

  const processInvoiceItem = async (localId, file) => {
    updateInvoiceItem(localId, { status: 'processing' });
    try {
      const ocrResult = hasPremium ? await prepareForOcr(file) : null;
      const [ocrData, aiData] = ocrResult
        ? await Promise.all([
            ocrResult.type === 'image'
              ? apiFetch('/api/ocr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imageUrl: ocrResult.dataUrl }) }).then(r => r.json()).catch(() => null)
              : Promise.resolve(null),
            apiFetch('/api/invoice-ai', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(ocrResult.type === 'image' ? { imageBase64: ocrResult.dataUrl } : { pdfText: ocrResult.text }),
            }).then(r => r.json()).catch(() => null),
          ])
        : [null, null];
      const update = { status: 'ready' };
      if (aiData?.lineItems?.length > 0) {
        const currency = aiData.currency || 'HUF';
        update.aiLineItems = aiData.lineItems; update.aiTotal = aiData.grandTotal || 0;
        update.aiCurrency = currency; update.foreignCurrency = currency !== 'HUF';
        if (aiData.grandTotal > 0 && currency === 'HUF') update.valueHuf = Math.round(aiData.grandTotal).toString();
        const names = aiData.lineItems.map(i => i.name).filter(Boolean);
        if (names.length) update.descriptionSuggestion = update.description = names.slice(0, 3).join(', ');
      }
      if (!update.valueHuf && ocrData?.suggestedValue > 0) {
        update.valueHuf = ocrData.suggestedValue.toString(); update.ocrValue = ocrData.suggestedValue;
      }
      // Populate invoice metadata from OCR
      if (aiData?.invoiceNumber) update.invoiceNumber = aiData.invoiceNumber;
      if (aiData?.kelteDatum)      update.kelteDatum      = aiData.kelteDatum;
      if (aiData?.teljesitesDatum) update.teljesitesDatum = aiData.teljesitesDatum;
      if (aiData?.fizetesiDatum)   update.fizetesiDatum   = aiData.fizetesiDatum;
      if (aiData?.paymentType)     update.paymentType     = aiData.paymentType;
      updateInvoiceItem(localId, update);
    } catch { updateInvoiceItem(localId, { status: 'error' }); }
  };

  const handleInvoiceFiles = async (files) => {
    // Photos are collected first, so that a long invoice can be shot in several parts. PDFs go straight on.
    const photos = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (photos.length) setInvoicePages(prev => [...prev, ...photos].slice(0, MAX_INVOICE_PAGES));
    const newItems = Array.from(files).filter(f => !f.type.startsWith('image/')).map(f => newInvoiceItem({ file: f, previewUrl: URL.createObjectURL(f), status: 'pending' }));
    setInvoiceItems(prev => [...prev, ...newItems]);
    for (const item of newItems) await processInvoiceItem(item.localId, item.file);
  };

  const analyzePages = async () => {
    setPagesBusy(true);
    try {
      const { groups, error } = await analyzeInvoicePages(invoicePages, hasPremium ? 'auto' : pagesSeparate ? 'each' : 'one', hasPremium);
      const items = await Promise.all(groups.map(async (g) => {
        const file = await stitchPages(g.files);
        return newInvoiceItem({ file, previewUrl: URL.createObjectURL(file), joined: g.files.length > 1, ...g.fields });
      }));
      setInvoiceItems(prev => [...prev, ...items]);
      setInvoicePages([]);
      if (error) onError(error);
    } catch {
      onError(tProj2('ocrFailed'));
    }
    setPagesBusy(false);
  };


  const handleInvoiceSubmit = async () => {
    if (guardReadOnly()) return;
    if (!invoiceItems.length) return;
    if (invoiceItems.some(i => i.status === 'processing' || i.status === 'pending')) {
      onError(tProj2('processingOcr')); return;
    }
    if (invoiceItems.find(i => {
      const isManual = !i.file;
      if (isManual) return !(Number(i.qty) > 0 && Number(i.unitPrice) > 0);
      return !(Number(i.valueHuf) > 0);
    })) {
      onError(tProj2('invoiceAmountHint')); return;
    }
    setSavingInvoices(true);
    try {
      const failed = [];
      await trackUploadIf(invoiceItems.some(i => i.file), async () => { for (const item of invoiceItems) {
        try {
          let imageUrl = null, storagePath = null;
          if (item.file) {
            // A joined picture is already compressed, and shrinking it would blur it
            const compressed = item.joined ? item.file : await processMediaFile(item.file);
            ({ imageUrl, storagePath } = await uploadInvoiceImage(compressed));
          }
          const isManual = !item.file;
          const computedValue = isManual && item.qty && item.unitPrice
            ? Math.round(Number(item.qty) * Number(item.unitPrice))
            : Math.round(Number(item.valueHuf));
          await createInvoice({
            projectId,
            valueHuf: computedValue,
            category: item.category,
            description: item.description.trim(),
            imageUrl: imageUrl || null, storagePath: storagePath || null,
            roomId: item.roomId || null,
            aiLineItems: item.aiLineItems?.length > 0 ? item.aiLineItems : null,
            aiTotal: item.aiTotal || null,
            ocrSuggestedValue: item.ocrValue,
            ...(isManual ? { quantity: Number(item.qty) || null, unit: item.unit || null, unitPrice: parseFloat(item.unitPrice) || null } : {}),
            invoiceNumber:    item.invoiceNumber?.trim() || null,
            kelteDatum:       item.kelteDatum || null,
            teljesitesDatum:  item.teljesitesDatum || null,
            fizetesiDatum:    item.fizetesiDatum || null,
            paymentType:      item.paymentType || null,
            invoiceTarget:    mode === 'client' ? 'client' : 'cost',
          });
        } catch { markUploadFailed(); failed.push(item.file?.name || '?'); }
      } });
      setSavingInvoices(false);
      if (failed.length) { onError(tProj2('ocrFailed')); }
      else onDone();
    } finally {
      setSavingInvoices(false);
    }
  };

  return {
    invoiceItems, invoicePages, pagesBusy, pagesSeparate, setPagesSeparate, savingInvoices,
    updateInvoiceItem, removeInvoiceItem, handleInvoiceFiles, analyzePages, handleInvoiceSubmit,
    addManualItem: () => setInvoiceItems(prev => [...prev, newInvoiceItem()]),
    removePage: (i) => setInvoicePages(prev => prev.filter((_, n) => n !== i)),
  };
}
