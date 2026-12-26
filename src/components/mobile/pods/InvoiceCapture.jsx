'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { formatMoney } from '@/lib/constants';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { processMediaFile } from '@/lib/mediaGate';
import { MAX_INVOICE_PAGES } from '@/lib/invoiceGroups';
import { analyzeInvoicePages, stitchPages } from '@/lib/invoicePages';
import Sheet from '@/components/mobile/Sheet';
import AmountInput from '@/components/mobile/AmountInput';
import InvoicePagesTray, { PageThumbs } from '@/components/mobile/InvoicePagesTray';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';
import InvoiceProjectPicker from '@/components/mobile/pods/InvoiceProjectPicker';
import { invoiceTargets, byRecentUse } from '@/lib/invoiceProjects';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { trackUpload } from '@/lib/uploadStatus';

const CATEGORIES = [['material', 'catMaterial'], ['labour', 'catLabour'], ['equipment', 'catTools'], ['delivery', 'catDelivery'], ['parking', 'catParking'], ['other', 'catOther']];

const field = { width: '100%', boxSizing: 'border-box', height: 52, border: 0, borderRadius: 16, background: 'var(--m-card)', padding: '0 14px', fontSize: 16, color: 'var(--m-ink)' };
const RECENT_KEY = 'epitek_invoice_recent';
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || {}; } catch { return {}; } };
const markRecent = (id) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify({ ...readRecent(), [id]: Date.now() })); } catch { /* private mode */ } };

const big = { width: '100%', minHeight: 60, border: 0, borderRadius: 30, color: '#fff', fontSize: 16, fontWeight: 700 };

/**
 * The dashboard's quick invoice: a camera button, photos, analysis, and only then the project.
 * The project page has its own flow, where the project is already known.
 */
export default function InvoiceCapture({ available, tier }) {
  const t = useTranslations('invoicePages');
  const tp = useTranslations('projects');
  const tPods = useTranslations('mobilePods');
  const { createInvoice, uploadInvoiceImage, userCurrency, projects, clients, collectives, activeCollectiveId, setActiveContext } = useApp();
  const { allowed: useAi } = useFeatureGate('ai_prompts');
  const cameraRef = useRef(null);
  const router = useRouter();

  const [files, setFiles] = useState([]);
  const [step, setStep] = useState(null); // 'pages' | 'busy' | 'review'
  const [invoices, setInvoices] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [tab, setTab] = useState('');
  const [loaded, setLoaded] = useState(null); // { projects, recent }, fetched when the camera opens
  const [separate, setSeparate] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState(null); // what was just saved, shown until the user says where to go
  const [opening, setOpening] = useState(false);
  const total = useRef(0);
  const run = useRef(0); // a deleted capture must not come back when its analysis ends
  const [saving, setSaving] = useState(false);

  const sorted = loaded ? byRecentUse(invoiceTargets(loaded.projects, { collectives: collectives || [], tier }), loaded.recent) : [];
  // Personal first, then the collectives; a workspace without a usable project is left out
  const workspaces = [
    { id: 'personal', name: tPods('personal'), color: PERSONAL_COLOR, projects: sorted.filter(p => !p.collective_id) },
    ...(collectives || []).map(c => ({ id: c.collective_id, name: c.name, color: podColor(c.color_slot ?? c.collective_id), projects: sorted.filter(p => p.collective_id === c.collective_id) })),
  ].filter(w => w.projects.length > 0);
  const workspace = workspaces.find(w => w.id === tab) || workspaces[0];
  // The most recently used project of the workspace is the guess until the user picks another
  const chosen = (workspace?.projects.find(p => p.id === projectId) || workspace?.projects[0])?.id;
  const clientName = (p) => (clients || []).find(c => c.id === p.client_id)?.name || '';

  // The context only holds the open workspace, so ask for all of them
  const load = async () => {
    const recent = readRecent();
    let all = projects || [];
    try {
        const res = await apiFetch('/api/workspace/combined');
        if (res.ok) {
          const data = await res.json();
          all = [...data.personal.projects, ...data.shared.projects];
        }
      } catch { /* offline: the open workspace's projects */ }
    setLoaded({ projects: all, recent });
  };

  const reset = () => { setFiles([]); setInvoices([]); setStep(null); setProjectId(''); setTab(''); setLoaded(null); setSeparate(false); setError(''); setConfirming(false); run.current += 1; total.current = 0; };
  const add = (list) => { setFiles(prev => [...prev, ...list].slice(0, MAX_INVOICE_PAGES)); setStep('pages'); setError(''); };
  const remove = (i) => setFiles(prev => prev.filter((_, n) => n !== i));
  const discard = () => { if (saving) return; if (files.length || invoices.length) setConfirming(true); else reset(); };

  const analyze = async (mode) => {
    setStep('busy');
    const current = run.current;
    const { groups, error: failure } = await analyzeInvoicePages(files, mode, useAi);
    if (current !== run.current) return;
    setInvoices(groups.map((g, i) => ({ id: `${Date.now()}_${i}`, valueHuf: '', category: 'material', description: '', ...g.fields, files: g.files })));
    setError(failure || '');
    setStep('review');
  };

  const update = (id, changes) => setInvoices(prev => prev.map(i => (i.id === id ? { ...i, ...changes } : i)));
  const canSave = !saving && chosen && invoices.length > 0 && invoices.every(i => Number(i.valueHuf) > 0);

  const save = async () => {
    setSaving(true);
    try {
      setError('');
      let left = invoices;
      try {
        await trackUpload(async () => { for (const invoice of invoices) {
          const picture = await stitchPages(invoice.files);
          const { imageUrl, storagePath } = await uploadInvoiceImage(invoice.files.length > 1 ? picture : await processMediaFile(picture));
          await createInvoice({
            projectId: chosen,
            valueHuf: Math.round(Number(invoice.valueHuf)),
            category: invoice.category,
            description: invoice.description.trim(),
            imageUrl, storagePath,
            aiLineItems: invoice.aiLineItems || null,
            aiTotal: invoice.aiTotal || null,
            ocrSuggestedValue: invoice.ocrValue,
            invoiceNumber: invoice.invoiceNumber || null,
            kelteDatum: invoice.kelteDatum || null,
            teljesitesDatum: invoice.teljesitesDatum || null,
            fizetesiDatum: invoice.fizetesiDatum || null,
            paymentType: invoice.paymentType || null,
            invoiceTarget: 'cost',
          });
          // A saved invoice leaves the list, so a retry cannot create it twice
          markRecent(chosen);
          total.current += Math.round(Number(invoice.valueHuf));
          left = left.filter(i => i.id !== invoice.id);
          setInvoices(left);
        } });
        const project = workspace.projects.find(p => p.id === chosen);
        setSaved({ id: chosen, collectiveId: project.collective_id || null, project: project.name, workspace: workspace.name, color: workspace.color, total: total.current });
        reset();
      } catch (err) {
        setError(err?.message || tp('ocrFailed'));
      }
      setSaving(false);
    } finally {
      setSaving(false);
    }
  };

  // The project page only knows the open workspace, so switch to the project's one first
  const openProject = async () => {
    setOpening(true);
    try {
      if ((activeCollectiveId || null) !== saved.collectiveId) await setActiveContext(saved.collectiveId);
      router.push(`${''}/projektek/${saved.id}`);
      setSaved(null);
    } catch (err) {
      setSaved(prev => ({ ...prev, error: err?.message || tp('ocrFailed') }));
    }
    setOpening(false);
  };

  return (
    <>
      {saved && (
        <Sheet onClose={() => setSaved(null)} ariaLabel={t('saved')}>
          <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '12px 0', textAlign: 'center' }}>
            <b style={{ fontSize: 20 }}>{t('saved')}</b>
            <b style={{ fontSize: 28 }}>{formatMoney(saved.total, userCurrency)}</b>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{saved.project}</span>
            <span style={{ fontSize: 13, color: 'var(--m-neutral-text)' }}>{saved.workspace}</span>
            {saved.error && <span role="alert" style={{ fontSize: 14, color: 'var(--m-danger)' }}>{saved.error}</span>}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setSaved(null)} style={{ ...big, flex: 1, minWidth: 0, background: 'var(--m-card)', color: 'var(--m-ink)', cursor: 'pointer' }}>{t('toDashboard')}</button>
            <button type="button" onClick={openProject} disabled={opening} style={{ ...big, flex: 1, minWidth: 0, background: saved.color.bg, color: saved.color.fg, cursor: 'pointer' }}>{opening ? '…' : t('toProject')}</button>
          </div>
        </Sheet>
      )}

      {/* Only the button hides: photos already taken are never dropped */}
      {available && <button
        type="button"
        onClick={() => { cameraRef.current?.click(); load(); }}
        aria-label={t('title')}
        style={{ position: 'fixed', zIndex: 20, right: 'calc(env(safe-area-inset-right) + 21px)', bottom: 'calc(env(safe-area-inset-bottom) + 84px)', width: 48, height: 48, borderRadius: 24, border: '1px solid var(--m-grab)', boxSizing: 'border-box', background: 'var(--m-card)', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 12px 24px -8px rgba(14,17,22,0.55)', cursor: 'pointer' }}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v12H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
      </button>}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={e => { const list = Array.from(e.target.files || []); e.target.value = ''; if (list.length) add(list); }} />

      {step && (
        // No onClose: the sheet has no X and a stray tap outside must not end it; the bin does
        <Sheet title={t('title')} ariaLabel={t('title')} maxHeight="94svh" footer={step !== 'pages' ? (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" aria-label={t('discard')} onClick={discard} disabled={saving} style={{ ...big, flex: 2, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--m-danger)', cursor: 'pointer' }}>
              <Trash2 size={22} aria-hidden="true" />
            </button>
            <button type="button" onClick={save} disabled={!canSave} style={{ ...big, flex: 8, minWidth: 0, background: canSave ? workspace.color.bg : 'var(--m-grab)', color: canSave ? workspace.color.fg : '#fff', cursor: canSave ? 'pointer' : 'default' }}>
              {saving ? '…' : tp('saveAll')}
            </button>
          </div>
        ) : null}>
          {error && <div role="alert" style={{ borderRadius: 16, padding: '10px 14px', background: 'var(--m-danger-bg)', color: 'var(--m-danger)', fontSize: 14, fontWeight: 600 }}>{error}</div>}

          {step === 'pages' && (
            <InvoicePagesTray files={files} onAdd={add} onRemove={remove} useAi={useAi} separate={separate} onSeparate={setSeparate} onAnalyze={() => analyze(useAi ? 'auto' : separate ? 'each' : 'one')} onDiscard={discard} discardLabel={t('discard')} />
          )}

          {step === 'busy' && <div role="status" style={{ padding: '32px 0', textAlign: 'center', fontSize: 15, fontWeight: 700 }}>{tp('processingOcr')}</div>}

          {step === 'review' && (
            <>
              {useAi && files.length > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 14, fontWeight: 700 }}>
                  <span>{t('found', { count: invoices.length })}</span>
                  <button type="button" disabled={saving} onClick={() => analyze(invoices.length > 1 ? 'one' : 'each')} style={{ minHeight: 44, padding: '0 14px', border: 0, borderRadius: 22, background: 'var(--m-card)', color: 'var(--m-ink)', fontWeight: 700, cursor: 'pointer' }}>
                    {invoices.length > 1 ? t('mergeInvoices') : t('splitInvoices')}
                  </button>
                </div>
              )}

              {invoices.map(invoice => (
                <div key={invoice.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 8, borderBottom: '1px solid var(--m-grab)' }}>
                  <PageThumbs files={invoice.files} />
                  {invoice.foreignCurrency && <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-warn)' }}>⚠ {tp('invoiceForeignCurrencyWarning')}</div>}
                  <AmountInput value={invoice.valueHuf} onChange={valueHuf => update(invoice.id, { valueHuf })} currency={userCurrency} label={tp('invoiceAmount')} style={{ ...field, height: 60, fontSize: 24, fontWeight: 700 }} />
                  <input maxLength={LIMIT.line} type="text" aria-label={tp('invoiceDescription')} placeholder={tp('invoiceDescription')} value={invoice.description} onChange={e => update(invoice.id, { description: e.target.value })} style={field} />
                  <select aria-label={t('category')} value={invoice.category} onChange={e => update(invoice.id, { category: e.target.value })} style={field}>
                    {CATEGORIES.map(([id, key]) => <option key={id} value={id}>{tp(key)}</option>)}
                  </select>
                </div>
              ))}

              {loaded ? (
                <InvoiceProjectPicker workspaces={workspaces} workspaceId={workspace?.id} value={chosen} clientName={clientName}
                  onWorkspace={id => { setTab(id); setProjectId(''); }}
                  onChange={(id, from) => { setProjectId(id); if (from) setTab(from); }} />
              ) : <div role="status" style={{ fontSize: 14, fontWeight: 600 }}>…</div>}
            </>
          )}
        </Sheet>
      )}

      {confirming && (
        <Sheet onClose={() => setConfirming(false)} ariaLabel={t('discardMessage')} zIndex={100}>
          <b style={{ fontSize: 18, textAlign: 'center', padding: '12px 0' }}>{t('discardMessage')}</b>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setConfirming(false)} style={{ ...big, flex: 1, background: 'var(--m-card)', color: 'var(--m-ink)' }}>{t('keep')}</button>
            <button type="button" onClick={reset} style={{ ...big, flex: 1, background: 'var(--m-danger)' }}>{t('discard')}</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
