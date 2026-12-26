'use client';

import { useTranslations } from 'next-intl';
import Sheet from '@/components/mobile/Sheet';
import { AlertModal } from '@/components/Modal';
import useAftersales from '@/hooks/useAftersales';
import { LIMIT } from '@/lib/textLimits';

const input = { boxSizing: 'border-box', width: '100%', minHeight: 52, border: 0, borderRadius: 18, padding: '0 16px', fontSize: 16, fontFamily: 'inherit', background: 'var(--m-card)', color: 'var(--m-ink)' };
const label = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, fontWeight: 700, color: 'var(--m-ink-2)' };
const small = { minHeight: 44, border: 0, borderRadius: 22, padding: '0 16px', fontSize: 14, fontWeight: 700, cursor: 'pointer' };

// Send a client a review request, a question about new work, or a bonus offer (mobile)
export default function AftersalesSheet({ client, onClose }) {
  const t = useTranslations('aftersales');
  const { fields, set, send, sending, blocked, reviews, decide, alert, clearAlert } = useAftersales(client);

  return (
    <>
      {/* Opened from inside the dark project pod: set the text colour here, or it inherits white.
          m-root brings the colour tokens, also where the desktop shell is around it. */}
      <div className="m-root" style={{ display: 'contents', color: 'var(--m-ink)' }}>
      <Sheet onClose={sending ? undefined : onClose} title={t('title')} ariaLabel={t('title')} maxHeight="92svh">
        {client && <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--m-ink-2)', overflowWrap: 'anywhere' }}>{[client.name, client.email].filter(Boolean).join(' · ')}</span>}

        {blocked ? <p role="status" style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{blocked}</p> : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {['review', 'inquiry', 'bonus'].map(kind => (
                <button key={kind} type="button" aria-pressed={fields.kind === kind} onClick={() => set('kind', kind)}
                  style={{ ...small, minHeight: 52, background: fields.kind === kind ? 'var(--m-ink)' : 'var(--m-card)', color: fields.kind === kind ? '#fff' : 'var(--m-ink)' }}>
                  {t(`kind.${kind}`)}
                </button>
              ))}
            </div>

            {fields.kind === 'review' && (
              <label style={label}>{t('googleUrl')}
                <input maxLength={LIMIT.url} type="url" inputMode="url" value={fields.googleUrl} onChange={e => set('googleUrl', e.target.value)} placeholder="https://g.page/r/…" style={input} />
              </label>
            )}
            {fields.kind === 'bonus' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <label style={label}>{t('percent')}
                  <input type="number" inputMode="numeric" min="1" max="90" value={fields.percent} onChange={e => set('percent', e.target.value)} style={input} />
                </label>
                <label style={label}>{t('days')}
                  <input type="number" inputMode="numeric" min="1" max="365" value={fields.days} onChange={e => set('days', e.target.value)} style={input} />
                </label>
              </div>
            )}
            <label style={label}>{t('message')}
              <textarea rows={3} maxLength={500} value={fields.message} onChange={e => set('message', e.target.value)} style={{ ...input, padding: '12px 16px', resize: 'vertical' }} />
            </label>
            <label style={label}>{t('language')}
              <select value={fields.locale} onChange={e => set('locale', e.target.value)} style={input}>
                <option value="hu">Magyar</option><option value="de">Deutsch</option><option value="en">English</option>
              </select>
            </label>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{t('consent')}</span>
            <button type="button" disabled={sending} onClick={send}
              style={{ flexShrink: 0, minHeight: 60, border: 0, borderRadius: 30, background: 'var(--m-ink)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', opacity: sending ? 0.45 : 1 }}>
              {sending ? '…' : t('send')}
            </button>
          </>
        )}

        {reviews.length > 0 && <span style={{ fontSize: 15, fontWeight: 700 }}>{t('reviews')}</span>}
        {reviews.map(r => (
          <div key={r.id} style={{ borderRadius: 18, background: 'var(--m-card)', padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span aria-label={`${r.rating}/5`} style={{ color: 'var(--warning)' }}>{'★'.repeat(r.rating)}</span>
            <span style={{ fontSize: 15, overflowWrap: 'anywhere' }}>{r.review_text}</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{[r.display_name, t(`status.${r.status}`), !r.publish_consent && t('noPublish')].filter(Boolean).join(' · ')}</span>
            {r.publish_consent && r.status !== 'published' && (
              <button type="button" style={{ ...small, background: 'var(--m-ink)', color: '#fff' }} onClick={() => decide(r, 'published')}>{t('publish')}</button>
            )}
            {r.status === 'published' && (
              <button type="button" style={{ ...small, background: 'var(--m-sheet-btn)', color: 'var(--m-ink)' }} onClick={() => decide(r, 'rejected')}>{t('hide')}</button>
            )}
          </div>
        ))}
      </Sheet>
      <AlertModal isOpen={alert.open} onClose={() => { clearAlert(); if (alert.type === 'success') onClose(); }} message={alert.message} type={alert.type} />
      </div>
    </>
  );
}
