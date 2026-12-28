'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2, Trash2, Upload, Wand2 } from 'lucide-react';
import Modal from '@/components/Modal';
import { SECTION_KEYS } from '@/lib/templateSections';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { markUploadFailed, trackUpload } from '@/lib/uploadStatus';
import useConfirmDelete from '@/components/mobile/useConfirmDelete';

const MAX_UPLOADS = 20;
const MIN_UPLOADS = 5;
const ACCEPTED = /\.(pdf|docx|doc|jpg|jpeg|png|webp)$/i;

async function errorOf(res, fallback) {
  const { error } = await res.json().catch(() => ({}));
  return error || fallback;
}

/** Describe the job, answer up to two questions, get a six-section draft. */
export function AiTemplateModal({ workType, onResult, onClose }) {
  const t = useTranslations('sablonok');
  const locale = useLocale();
  const [description, setDescription] = useState('');
  const [hourlyRate, setHourlyRate] = useState('10000');
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const call = async (phase, extra = {}) => {
    const res = await apiFetch('/api/sablonok/ai-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description, work_type: workType || undefined, phase, locale, hourly_rate: Math.max(1000, Number(hourlyRate) || 10000), ...extra }),
    });
    if (!res.ok) throw new Error(await errorOf(res, t('aiError')));
    return res.json();
  };

  const run = async (answered) => {
    setBusy(true); setError('');
    try {
      if (!answered) {
        const check = await call('analyze');
        if (check.status === 'needs_clarification' && check.questions?.length) {
          setQuestions(check.questions); setAnswers({}); setBusy(false);
          return;
        }
      }
      const result = await call('generate', { answers: answered || {} });
      const entries = SECTION_KEYS.flatMap((section, si) => (result.sections?.[section] ?? []).map((entry, ei) => ({
        ...entry, id: `local-${si}-${ei}-${Date.now()}`, section, sort_order: si * 100 + ei,
      })));
      onResult({ name: result.template_name || '', entries });
    } catch (e) {
      setError(e.message || t('aiError'));
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={busy ? undefined : onClose} title={t('stepAiTitle')} maxWidth="520px">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {questions.length === 0 ? (
          <>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ fontSize: 13 }}>{t('aiDescriptionLabel')}</b>
              <textarea maxLength={LIMIT.prompt} className="dk-input" autoFocus value={description} disabled={busy} onChange={e => setDescription(e.target.value)}
                placeholder={t('aiDescriptionPlaceholder')} style={{ height: 110, padding: '12px 14px', resize: 'vertical' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ fontSize: 13 }}>{t('aiHourlyRateLabel')}</b>
              <input type="number" min="1000" step="500" className="dk-input" value={hourlyRate} disabled={busy} onChange={e => setHourlyRate(e.target.value)} />
              <span className="dk-m">{t('aiHourlyRateHint')}</span>
            </label>
          </>
        ) : (
          <>
            <b>{t('aiQuestionsTitle')}</b>
            {questions.map(q => (
              <div key={q.key} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ fontWeight: 700, fontSize: 14 }}>{q.text?.includes(' ') ? q.text : (q.text || '').replace(/_/g, ' ')}</span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {(q.options?.length ? q.options : [t('aiYes'), t('aiNo')]).slice(0, 5).map(option => (
                    <button key={option} type="button" aria-pressed={answers[q.key] === option} disabled={busy}
                      className={`dk-btn ${answers[q.key] === option ? 'dk-btn-dark' : 'dk-btn-l'}`}
                      onClick={() => setAnswers(a => ({ ...a, [q.key]: option }))}>
                      {option}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
        {busy && <span className="dk-m" role="status">{t('aiLoadingSubtitle')} {t('aiLoadingWarning')}</span>}
        {error && <span className="dk-error" role="alert">{error}</span>}
        <button type="button" className="dk-btn dk-btn-dark" style={{ justifyContent: 'center' }}
          disabled={busy || !description.trim() || (questions.length > 0 && !questions.every(q => answers[q.key] !== undefined))}
          onClick={() => run(questions.length ? answers : null)}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Wand2 size={16} aria-hidden="true" />}
          {questions.length ? t('aiContinueBtn') : t('aiAnalyzeBtn')}
        </button>
      </div>
    </Modal>
  );
}

/** Past offers the user uploaded; five or more can be turned into template suggestions. */
export function GalleryModal({ onGenerated, onClose }) {
  const { askDelete, confirmDialog } = useConfirmDelete();
  const tc = useTranslations('common');
  const t = useTranslations('sablonok');
  const [uploads, setUploads] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);

  useEffect(() => {
    apiFetch('/api/uploaded-quotes', { quiet: true })
      .then(async res => { if (!res.ok) throw new Error(await errorOf(res, t('offerUploadError'))); return res.json(); })
      .then(d => setUploads(d.uploads || []))
      .catch(e => { setUploads([]); setError(e.message); });
  }, [t]);

  const upload = async (event) => {
    const files = Array.from(event.target.files || []).slice(0, MAX_UPLOADS - (uploads?.length || 0));
    event.target.value = '';
    if (!files.length) return;
    setError('');
    if (files.some(f => !ACCEPTED.test(f.name))) { setError(t('offerInvalidType')); return; }
    if (files.some(f => f.size > 10 * 1024 * 1024)) { setError(t('offerFileTooLarge')); return; }
    setUploading(true);
    try {
      const form = new FormData();
      files.forEach(f => form.append('file', f));
      const res = await trackUpload(() => apiFetch('/api/uploaded-quotes', { quiet: true, method: 'POST', body: form }));
      if (!res.ok) throw new Error(await errorOf(res, t('offerUploadError')));
      const { uploaded, errors } = await res.json();
      setUploads(prev => [...(uploaded || []), ...(prev || [])]);
      if (errors?.length) markUploadFailed();
      if (errors?.length) setError(errors.map(e => `${e.file_name}: ${e.error}`).join('\n'));
    } catch (e) {
      setError(e.message || t('offerUploadError'));
    }
    setUploading(false);
  };

  const remove = async (id) => {
    setError('');
    const res = await apiFetch(`/api/uploaded-quotes/${id}`, { quiet: true, method: 'DELETE' });
    if (!res.ok) { setError(await errorOf(res, t('offerUploadError'))); return; }
    setUploads(prev => prev.filter(u => u.id !== id));
  };

  const generate = async () => {
    setGenerating(true); setError('');
    try {
      const res = await apiFetch('/api/uploaded-quotes/generate-templates', { quiet: true, method: 'POST' });
      if (!res.ok) throw new Error(await errorOf(res, t('offerUploadError')));
      await onGenerated();
      onClose();
    } catch (e) {
      setError(e.message || t('offerUploadError'));
      setGenerating(false);
    }
  };

  const count = uploads?.length || 0;
  return (
    <>
    <Modal isOpen onClose={generating || uploading ? undefined : onClose} title={t('gallerySheetTitle')} maxWidth="560px">
      {generating ? (
        <div role="status" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '24px 0', textAlign: 'center' }}>
          <Loader2 size={32} className="animate-spin" aria-hidden="true" />
          <b>{t('progressTitle')}</b>
          <span className="dk-m">{t('progressWarning')}</span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span className="dk-m">{t('galleryInfoDesc')}</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
            {!uploads && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
            {uploads && count === 0 && <span className="dk-m">{t('galleryEmptyHint')}</span>}
            {(uploads || []).map(u => (
              <div key={u.id} className="dk-note" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700, fontSize: 13 }}>{u.file_name}</span>
                <button type="button" className="dk-btn dk-btn-l" style={{ width: 44, padding: 0, justifyContent: 'center' }} onClick={() => askDelete(() => remove(u.id), { message: tc('deleteFileConfirm') })} aria-label={t('offerDeleteBtn')}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          <span className="dk-m">{t('galleryCountLabel', { count })}{count < MIN_UPLOADS ? ` · ${t('galleryMinHint', { need: MIN_UPLOADS - count })}` : ''}</span>
          {error && <span className="dk-error" role="alert" style={{ whiteSpace: 'pre-line' }}>{error}</span>}
          <input ref={input} type="file" multiple hidden accept=".pdf,.docx,.doc,.jpg,.jpeg,.png,.webp" onChange={upload} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="dk-btn dk-btn-l" style={{ flex: 1, justifyContent: 'center' }} disabled={!uploads || uploading || count >= MAX_UPLOADS} onClick={() => input.current?.click()}>
              {uploading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />} {uploading ? t('offerUploading') : t('galleryAddBtn')}
            </button>
            <button type="button" className="dk-btn dk-btn-dark" style={{ flex: 1, justifyContent: 'center' }} disabled={uploading || count < MIN_UPLOADS} onClick={generate}>
              <Wand2 size={16} aria-hidden="true" /> {t('galleryGenerateBtn')}
            </button>
          </div>
        </div>
      )}
    </Modal>
    {confirmDialog}
    </>
  );
}
