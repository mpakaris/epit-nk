import { canMutateDoc, canMutateEntry } from '@/lib/permissions';
import { throwOnError } from '@/lib/ReadOnlyError';
import { apiFetch } from '@/lib/apiFetch';
import { refuseOwnerOnly } from '@/lib/ownerOnly';

export function makeQuoteActions({
  quotes, quoteEntries, quoteSections, users,
  setQuotes, setQuoteEntries, setQuoteSections, setProjects,
  uid, isEffectiveSuperAdmin, collectives, effectiveUser, activeCollectiveId, supabase,
}) {
  const createQuote = async ({ title, location, workType, description, startDate, endDate, clientId, sharedWith = [], taxPercent = 27, collectiveId: collectiveIdOverride, surveyId, jobId, preCheckId, skipStarter }) => {
    if (!effectiveUser) throw new Error('Bejelentkezés szükséges!');
    const targetCollectiveId = collectiveIdOverride !== undefined ? collectiveIdOverride : (activeCollectiveId ?? null);
    const res = await apiFetch('/api/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner_id:      effectiveUser.id,
        collective_id: targetCollectiveId,
        title,
        location,
        work_type: workType,
        description,
        start_date: startDate || null,
        end_date: endDate || null,
        client_id: clientId || null,
        created_by: effectiveUser.id,
        shared_with: sharedWith,
        tax_percent: Number(taxPercent) || 0,
        survey_id: surveyId || null,
        skip_starter: !!skipStarter,
        job_id: jobId,
        pre_check_id: preCheckId,
      }),
    });
    const payload = await res.json();
    if (!res.ok) {
      const err = new Error(payload.error || 'Hiba az ajánlat létrehozásakor');
      err.code = payload.code; err.docType = payload.docType;
      throw err;
    }
    const data = payload.quote;
    setQuotes(prev => [data, ...prev]);
    if (payload.sections?.length) setQuoteSections(prev => [...prev, ...payload.sections]);
    if (payload.entries?.length)  setQuoteEntries(prev  => [...prev, ...payload.entries]);
    return data;
  };

  const updateQuote = async (quoteId, fields) => {
    const res = await apiFetch(`/api/quotes/${quoteId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...fields,
        updated_at: new Date().toISOString(),
        updated_by_name: effectiveUser?.display_name || null,
      }),
    });
    const data = await res.json();
    throwOnError(res, data, 'Hiba az ajánlat módosításakor');
    setQuotes(prev => prev.map(q => q.id === quoteId ? data.quote : q));
    return data.quote;
  };

  const updateQuoteStatus = (quoteId, status) => updateQuote(quoteId, { status });

  const deleteQuote = async (quoteId) => {
    const res = await apiFetch(`/api/quotes/${quoteId}`, { method: 'DELETE' });
    const data = await res.json();
    // 404 means already deleted — still clean up local state
    if (!res.ok && res.status !== 404) throw new Error(data.error || 'Hiba az ajánlat törlésekor');
    setQuotes(prev => prev.filter(q => q.id !== quoteId));
    setQuoteEntries(prev => prev.filter(e => e.quote_id !== quoteId));
    setQuoteSections(prev => prev.filter(s => s.quote_id !== quoteId));
  };

  const cacheQuote = (quote) => {
    setQuotes(prev => prev.some(q => q.id === quote.id)
      ? prev.map(q => q.id === quote.id ? quote : q)
      : [...prev, quote]);
  };

  // ---- Quote sections ---------------------------------------------------------

  const createQuoteSection = async (quoteId, { name, description, width_m, length_m, height_m, window_count, door_count, survey_entry_id, sort_order, start_date, end_date }) => {
    const res = await apiFetch(`/api/quotes/${quoteId}/sections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description, width_m, length_m, height_m, window_count, door_count, survey_entry_id, sort_order, start_date, end_date }),
    });
    const data = await res.json();
    throwOnError(res, data, 'Hiba a szekció létrehozásakor');
    setQuoteSections(prev => [...prev, data.section]);
    return data.section;
  };

  const updateQuoteSection = async (quoteId, sectionId, fields) => {
    const quote   = quotes.find(q => q.id === quoteId);
    const section = quoteSections.find(s => s.id === sectionId);
    if (quote && !canMutateEntry({ doc: quote, entry: section, uid, isEffectiveSuperAdmin, collectives }))
      refuseOwnerOnly();
    const res = await apiFetch(`/api/quotes/${quoteId}/sections/${sectionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    const data = await res.json();
    throwOnError(res, data, 'Hiba a módosításkor');
    setQuoteSections(prev => prev.map(s => s.id === sectionId ? data.section : s));
    return data.section;
  };

  const deleteQuoteSection = async (quoteId, sectionId) => {
    const quote   = quotes.find(q => q.id === quoteId);
    const section = quoteSections.find(s => s.id === sectionId);
    if (quote && !canMutateEntry({ doc: quote, entry: section, uid, isEffectiveSuperAdmin, collectives }))
      refuseOwnerOnly();
    const res = await apiFetch(`/api/quotes/${quoteId}/sections/${sectionId}`, { method: 'DELETE' });
    const data = await res.json();
    throwOnError(res, data, 'Hiba a törléskor');
    setQuoteSections(prev => prev.filter(s => s.id !== sectionId));
    setQuoteEntries(prev => prev.map(e => e.section_id === sectionId ? { ...e, section_id: null } : e));
  };

  const shareQuoteWith = async (quoteId, userId) => {
    const quote = quotes.find(q => q.id === quoteId);
    if (!quote) return;
    if (!canMutateDoc({ doc: quote, uid, isEffectiveSuperAdmin, collectives })) refuseOwnerOnly();
    const recipient = users.find(u => u.id === userId);
    if (!recipient) throw new Error('A felhasználó nem található!');
    const newShared = [...new Set([...(quote.shared_with || []), userId])];
    return updateQuote(quoteId, { shared_with: newShared });
  };

  const unshareQuoteWith = async (quoteId, userId) => {
    const quote = quotes.find(q => q.id === quoteId);
    if (!quote) return;
    if (!canMutateDoc({ doc: quote, uid, isEffectiveSuperAdmin, collectives })) refuseOwnerOnly();
    const newShared = (quote.shared_with || []).filter(id => id !== userId);
    return updateQuote(quoteId, { shared_with: newShared });
  };

  // ---- Quote entries ----------------------------------------------------------

  const createQuoteEntry = async ({ quoteId, userId, workDescription, amountHuf, notes, entryType, quantity, unit, unitPrice, sectionId, product, steps }) => {
    if (!effectiveUser) throw new Error('Bejelentkezés szükséges!');
    const payload = {
      quote_id: quoteId,
      user_id: userId || effectiveUser.id,
      entry_type: entryType || 'other',
      work_description: workDescription,
      quantity: quantity != null ? Number(quantity) : null,
      unit: unit || null,
      unit_price: unitPrice != null ? Number(unitPrice) : null,
      amount_huf: Number(amountHuf),
      notes: notes || '',
      steps: steps || [],
      section_id: sectionId || null,
      created_by_name: effectiveUser.display_name || null,
      pricing_product_id: product?.pricing_product_id || null,
      pricing_product_name: product?.pricing_product_name || null,
      pricing_product_image_url: product?.pricing_product_image_url || null,
      pricing_product_url: product?.pricing_product_url || null,
    };
    const res = await apiFetch(`/api/quotes/${quoteId}/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    throwOnError(res, data, 'Hiba a tétel létrehozásakor');
    setQuoteEntries(prev => [...prev, data.entry]);
    return data.entry;
  };

  const updateQuoteEntry = async (entryId, fields) => {
    const entry = quoteEntries.find(e => e.id === entryId);
    if (!entry) return;
    const quote = quotes.find(q => q.id === entry.quote_id);
    if (quote && !canMutateEntry({ doc: quote, entry, uid, isEffectiveSuperAdmin, collectives }))
      refuseOwnerOnly();
    const res = await apiFetch(`/api/quotes/${entry.quote_id}/entries/${entryId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    const data = await res.json();
    throwOnError(res, data, 'Hiba a tétel módosításakor');
    setQuoteEntries(prev => prev.map(e => e.id === entryId ? data.entry : e));
    return data.entry;
  };

  const deleteQuoteEntry = async (entryId) => {
    const entry = quoteEntries.find(e => e.id === entryId);
    if (!entry) return;
    const quote = quotes.find(q => q.id === entry.quote_id);
    if (quote && !canMutateEntry({ doc: quote, entry, uid, isEffectiveSuperAdmin, collectives }))
      refuseOwnerOnly();
    const res = await apiFetch(`/api/quotes/${entry.quote_id}/entries/${entryId}`, { method: 'DELETE' });
    const data = await res.json();
    throwOnError(res, data, 'Hiba a tétel törlésekor');
    setQuoteEntries(prev => prev.filter(e => e.id !== entryId));
  };

  const convertQuoteToProject = async (quoteId) => {
    const res = await apiFetch(`/api/quotes/${quoteId}/accept`, { method: 'POST' });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(body.error || 'Hiba történt. Kérjük, próbáld újra.');
      err.code = body.code; err.docType = body.docType;
      throw err;
    }

    const proj = body.project;
    // The offer may already have had its project
    setProjects(prev => (prev.some(p => p.id === proj.id) ? prev : [{ ...proj, members: [] }, ...prev]));
    setQuotes(prev => prev.map(q => q.id === quoteId ? { ...q, status: 'accepted', project_id: proj.id } : q));
    return proj;
  };

  return {
    createQuote, updateQuote, updateQuoteStatus, deleteQuote, cacheQuote,
    shareQuoteWith, unshareQuoteWith,
    createQuoteSection, updateQuoteSection, deleteQuoteSection,
    createQuoteEntry, updateQuoteEntry, deleteQuoteEntry,
    convertQuoteToProject,
  };
}
