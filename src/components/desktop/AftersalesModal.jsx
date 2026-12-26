'use client';

import { useTranslations } from 'next-intl';
import Modal, { AlertModal } from '@/components/Modal';
import useAftersales from '@/hooks/useAftersales';
import { LIMIT } from '@/lib/textLimits';

const label = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, fontWeight: 700 };

// Send a client a review request, a question about new work, or a bonus offer (desktop)
export default function AftersalesModal({ client, onClose }) {
  const t = useTranslations('aftersales');
  const { fields, set, send, sending, blocked, reviews, decide, alert, clearAlert } = useAftersales(client);

  return (
    <>
      <Modal isOpen onClose={() => !sending && onClose()} title={t('title')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {client && <span className="dk-m">{[client.name, client.email].filter(Boolean).join(' · ')}</span>}

          {blocked ? <p role="status" style={{ margin: 0 }}>{blocked}</p> : (
            <form onSubmit={e => { e.preventDefault(); send(); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                {['review', 'inquiry', 'bonus'].map(kind => (
                  <button key={kind} type="button" aria-pressed={fields.kind === kind} onClick={() => set('kind', kind)}
                    className={`dk-btn ${fields.kind === kind ? 'dk-btn-dark' : 'dk-btn-l'}`} style={{ flex: 1, justifyContent: 'center' }}>
                    {t(`kind.${kind}`)}
                  </button>
                ))}
              </div>

              {fields.kind === 'review' && (
                <label style={label}>{t('googleUrl')}
                  <input maxLength={LIMIT.url} type="url" className="dk-input" value={fields.googleUrl} onChange={e => set('googleUrl', e.target.value)} placeholder="https://g.page/r/…" />
                </label>
              )}
              {fields.kind === 'bonus' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <label style={label}>{t('percent')}
                    <input type="number" className="dk-input" min="1" max="90" value={fields.percent} onChange={e => set('percent', e.target.value)} />
                  </label>
                  <label style={label}>{t('days')}
                    <input type="number" className="dk-input" min="1" max="365" value={fields.days} onChange={e => set('days', e.target.value)} />
                  </label>
                </div>
              )}
              <label style={label}>{t('message')}
                <textarea className="dk-input" rows={3} maxLength={500} value={fields.message} onChange={e => set('message', e.target.value)} style={{ height: 'auto', padding: '10px 14px' }} />
              </label>
              <label style={label}>{t('language')}
                <select className="dk-input" value={fields.locale} onChange={e => set('locale', e.target.value)}>
                  <option value="hu">Magyar</option><option value="de">Deutsch</option><option value="en">English</option>
                </select>
              </label>
              <span className="dk-m">{t('consent')}</span>
              <button type="submit" className="dk-btn dk-btn-dark" disabled={sending} style={{ alignSelf: 'flex-end' }}>{sending ? '…' : t('send')}</button>
            </form>
          )}

          {reviews.length > 0 && <b>{t('reviews')}</b>}
          {reviews.map(r => (
            <div key={r.id} style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span aria-label={`${r.rating}/5`} style={{ color: 'var(--warning)' }}>{'★'.repeat(r.rating)}</span>
              <span>{r.review_text}</span>
              <span className="dk-m">{[r.display_name, t(`status.${r.status}`), !r.publish_consent && t('noPublish')].filter(Boolean).join(' · ')}</span>
              {r.publish_consent && r.status !== 'published' && <button type="button" className="dk-btn dk-btn-dark" style={{ alignSelf: 'flex-start' }} onClick={() => decide(r, 'published')}>{t('publish')}</button>}
              {r.status === 'published' && <button type="button" className="dk-btn dk-btn-l" style={{ alignSelf: 'flex-start' }} onClick={() => decide(r, 'rejected')}>{t('hide')}</button>}
            </div>
          ))}
        </div>
      </Modal>
      <AlertModal isOpen={alert.open} onClose={() => { clearAlert(); if (alert.type === 'success') onClose(); }} message={alert.message} type={alert.type} />
    </>
  );
}
