'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowLeft, Eye, FileText, Ruler, Trash2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { ConfirmModal } from '@/components/Modal';
import { newDocumentPath } from '@/lib/cardSteps';
import { preCheckUrl } from '@/lib/preCheckQuestions';
import SendPreCheck from './SendPreCheck';
import { STATUS_KEY } from './PreCheckListDesktop';
import { apiFetch } from '@/lib/apiFetch';

const CARD = { padding: 20, display: 'flex', flexDirection: 'column', gap: 12 };

export default function PreCheckDetailDesktop() {
  const { id } = useParams();
  const router = useRouter();
  const t = useTranslations('preCheck');
  const tc = useTranslations('common');
  const locale = useLocale();
  const { isDemoMode } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirmClose, setConfirmClose] = useState(false);
  const [error, setError] = useState('');
  const prefix = isDemoMode ? '/demo' : '';

  useEffect(() => {
    let cancelled = false;
    apiFetch(`/api/pre-checks/${id}`, { quiet: true })
      .then(async res => {
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) setData(body);
        else if (res.status !== 404) setError(body.error || tc('genericError'));
      })
      .catch(() => { if (!cancelled) setError(tc('genericError')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, tc]);

  const decline = async () => {
    setError('');
    try {
      const res = await apiFetch(`/api/pre-checks/${id}`, { quiet: true,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close' }),
      });
      if (res.ok) { router.push(`${prefix}/elozetesek`); return; }
      setError((await res.json().catch(() => ({}))).error || tc('genericError'));
    } catch {
      setError(tc('genericError'));
    }
  };

  const preCheck = data?.pre_check;
  const media = data?.media || [];
  const create = (type) => router.push(`${prefix}${newDocumentPath(type, { title: preCheck.title, jobId: preCheck.job_id, collectiveId: preCheck.collective_id, preCheckId: preCheck.id })}`);
  const voiceText = preCheck?.voice_notes?.[0]?.text;

  return (
    <div className="dk-page dk-mod-precheck">
      <header className="dk-mh">
        <span className="dk-gl" aria-hidden="true" />
        <button type="button" className="dk-btn dk-btn-g" onClick={() => router.push(`${prefix}/elozetesek`)} aria-label={tc('back')} style={{ width: 44, padding: 0, justifyContent: 'center' }}>
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span className="dk-kick">{t('detailTitle')}</span>
          <h1 className="dk-h1">{preCheck?.title || (loading ? '…' : error ? t('detailTitle') : t('notFound'))}</h1>
        </div>
        {preCheck && <span className="dk-badge">{t(STATUS_KEY[preCheck.status] || 'statusPending')}</span>}
      </header>

      {!preCheck && error && <div style={{ padding: 32 }}><span className="dk-error" role="alert">{error}</span></div>}

      {preCheck && (
        <div className="dk-body" style={{ padding: '20px 32px', overflowY: 'auto' }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
              {voiceText && (
                <section className="dk-card" style={CARD}>
                  <b>{t('dictatedText')}</b>
                  <span style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.6 }}>{voiceText}</span>
                </section>
              )}
              <section className="dk-card" style={CARD}>
                <b>{t('questionsAndAnswers')}</b>
                {(preCheck.questions || []).map((q, i) => {
                  const answer = (preCheck.answers || []).find(a => a.question_id === q.id)?.value;
                  return (
                    <div key={q.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span className="dk-m">{i + 1}. {q.text}</span>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>{answer || (preCheck.status === 'submitted' ? '—' : t('noAnswerYet'))}</span>
                    </div>
                  );
                })}
                {preCheck.client_note && (
                  <div className="dk-note" style={{ cursor: 'default' }}>
                    <span className="dk-m">{t('detailClientNote')}</span>
                    <span style={{ fontSize: 14 }}>{preCheck.client_note}</span>
                  </div>
                )}
              </section>
              <section className="dk-card" style={CARD}>
                <b>{t('detailMediaTitle')}</b>
                {media.length === 0 && <span className="dk-m">{t('detailNoMedia')}</span>}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
                  {media.map(m => (m.mime_type?.startsWith('image/')
                    ? <a key={m.id} href={m.public_url} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={m.public_url} alt={m.file_name || ''} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 12, display: 'block' }} />
                      </a>
                    : <video key={m.id} src={m.public_url} controls aria-label={t('video')} style={{ width: '100%', borderRadius: 12 }} />))}
                </div>
              </section>
            </div>

            <aside className="dk-card" style={{ ...CARD, width: 340, flexShrink: 0 }}>
              {[preCheck.contact_name, preCheck.contact_email, preCheck.contact_phone].filter(Boolean).map(v => <span key={v} className="dk-m">{v}</span>)}
              {preCheck.submitted_at && <span className="dk-m">{t('submittedAt')}: {new Date(preCheck.submitted_at).toLocaleDateString(locale)}</span>}
              {preCheck.status === 'pending' && <SendPreCheck preCheck={preCheck} />}
              <button type="button" className="dk-btn dk-btn-l" onClick={() => window.open(`${preCheckUrl(preCheck)}?preview=1`, '_blank')}>
                <Eye size={16} aria-hidden="true" /> {t('actionPreview')}
              </button>
              <button type="button" className="dk-btn dk-btn-l" onClick={() => create('survey')}>
                <Ruler size={16} aria-hidden="true" /> {t('actionCreateSurvey')}
              </button>
              <button type="button" className="dk-btn dk-btn-l" onClick={() => create('quote')}>
                <FileText size={16} aria-hidden="true" /> {t('actionCreateOffer')}
              </button>
              {preCheck.status !== 'closed' && (
                <button type="button" className="dk-btn" style={{ background: '#FDECEC', color: '#B71C1C' }} onClick={() => setConfirmClose(true)}>
                  <Trash2 size={16} aria-hidden="true" /> {t('actionDecline')}
                </button>
              )}
              {error && <span className="dk-error" role="alert">{error}</span>}
            </aside>
          </div>
        </div>
      )}

      <ConfirmModal isOpen={confirmClose} onClose={() => setConfirmClose(false)} onConfirm={decline}
        title={t('declineConfirmTitle')} message={t('declineConfirmBody')} confirmLabel={t('declineConfirmBtn')} />
    </div>
  );
}
