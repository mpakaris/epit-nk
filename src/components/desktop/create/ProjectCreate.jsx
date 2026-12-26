'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import UpgradeModal from '@/components/UpgradeModal';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import CreateDialog, { Field, WorkspaceChips } from './CreateDialog';
import ClientField from './ClientField';
import { useCreateDoc } from './useCreateDoc';

export default function ProjectCreate() {
  const t = useTranslations('projects');
  const tq = useTranslations('quotes');
  const { quotes = [], projects = [], activeCollectiveId, currentUser, createProject, refreshSupabaseData, isDemoMode } = useApp();
  const doc = useCreateDoc();
  const { params } = doc;

  const [name, setName] = useState(params.get('title') || '');
  const [clientId, setClientId] = useState(params.get('client') || '');
  const [quoteId, setQuoteId] = useState(params.get('quote') || '');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(null);

  // In a collective the context holds only its offers; the user's own are fetched too
  const [personalQuotes, setPersonalQuotes] = useState([]);
  useEffect(() => {
    if (!activeCollectiveId || isDemoMode) return;
    apiFetch('/api/quotes')
      .then(r => (r.ok ? r.json() : null))
      .then(d => d?.quotes && setPersonalQuotes(d.quotes))
      .catch(() => {});
  }, [activeCollectiveId, isDemoMode]);

  const all = [...quotes, ...personalQuotes.filter(p => !quotes.some(q => q.id === p.id))];
  // An offer gets one project: those that have one are not offered again
  const freeQuotes = all.filter(q => !q.deleted_at && !(q.project_id && projects.some(p => p.id === q.project_id)));

  const pickQuote = (id) => {
    setQuoteId(id);
    const q = all.find(x => x.id === id);
    if (!q) return;
    if (!name) setName(q.title || '');
    if (!clientId && q.client_id) setClientId(q.client_id);
    if (!startDate && q.start_date) setStartDate(q.start_date);
    if (!endDate && q.end_date) setEndDate(q.end_date);
    if (!description && q.description) setDescription(q.description);
    if (q.collective_id) doc.setCollectiveId(q.collective_id);
  };

  const submit = async () => {
    setError('');
    setBusy(true);
    const fields = {
      name: name.trim(), description: description.trim() || null, clientId: clientId || null,
      collectiveId: doc.ownerCollectiveId, startDate: startDate || null, endDate: endDate || null,
      surveyId: params.get('survey') || undefined, jobId: params.get('job') || undefined,
      memberIds: currentUser?.id ? [currentUser.id] : [],
    };
    try {
      let project;
      if (isDemoMode) {
        project = await createProject(fields);
      } else {
        const res = await apiFetch('/api/projects', { quiet: true,
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...fields, quoteId: quoteId || null }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(data.error || t('createError')), { code: data.code, docType: data.docType });
        project = data.project;
        await doc.offerToCollective('project', project.id);
        await refreshSupabaseData();
      }
      doc.open(`/projektek/${project.id}`);
    } catch (err) {
      if (err.code === 'LIMIT_REACHED') setLimit(err.docType);
      else setError(err.message || t('createError'));
      setBusy(false);
    }
  };

  return (
    <>
      <CreateDialog
        type="project" doc={doc} title={t('newProject')} onClose={doc.close} onSubmit={submit} busy={busy} error={error} gate={doc.gate}
        disabled={!name.trim()} submitLabel={t('createProject')}
      >
        <WorkspaceChips collectives={doc.card ? [] : doc.collectives} value={doc.collectiveId} onChange={doc.setCollectiveId} />
        {!doc.card?.name && (
          <Field label={t('nameLabel')}>
            <input className="dk-input" autoFocus required maxLength={LIMIT.name} value={name} onChange={e => setName(e.target.value)} placeholder={t('namePlaceholder')} />
          </Field>
        )}
        <Field label={t('linkedQuote')}>
          <select className="dk-input" value={quoteId} onChange={e => pickQuote(e.target.value)} disabled={!freeQuotes.length}>
            <option value="">{t('noLinkedQuote')}</option>
            {freeQuotes.map(q => <option key={q.id} value={q.id}>{q.title}</option>)}
          </select>
        </Field>
        {!doc.card?.clientId && <ClientField collectiveId={doc.collectiveId} value={clientId} onChange={setClientId} />}
        <details className="dk-cr-more">
          <summary>{tq('details')}</summary>
          <div className="dk-cr">
            <Field label={tq('descriptionLabel')}>
              <textarea className="dk-input dk-cr-text" maxLength={LIMIT.prompt} value={description} onChange={e => setDescription(e.target.value)} />
            </Field>
            <div className="dk-cr-row">
              <Field label={tq('plannedStart')}>
                <input type="date" className="dk-input" value={startDate} onChange={e => setStartDate(e.target.value)} />
              </Field>
              <Field label={tq('plannedEnd')}>
                <input type="date" className="dk-input" min={startDate || undefined} value={endDate} onChange={e => setEndDate(e.target.value)} />
              </Field>
            </div>
          </div>
        </details>
      </CreateDialog>
      <UpgradeModal isOpen={!!limit} onClose={() => setLimit(null)} docType={limit} />
    </>
  );
}
