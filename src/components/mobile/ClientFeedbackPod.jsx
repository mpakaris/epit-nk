'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useClientComments } from '@/hooks/useClientComments';
import styles from './ClientFeedbackPod.module.css';

const LABEL = { accepted: 'feedbackAccepted', rejected: 'feedbackRejected', question: 'feedbackQuestion' };

/** The client's questions and answers from the portal, on the phone's quote screen. */
export default function ClientFeedbackPod({ quoteId }) {
  const t = useTranslations('quotes');
  const locale = useLocale();
  const { comments, resolving, toggleResolve } = useClientComments(quoteId);
  if (!comments?.length) return null;

  const when = iso => new Date(iso).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div className={styles.pod}>
      <b className={styles.title}>{t('clientFeedback')}</b>
      {comments.map(c => (
        <div key={c.id} className={c.resolved_at ? styles.done : styles.item}>
          <span className={styles.meta}><b>{t(LABEL[c.action] || LABEL.question)}</b> · {c.client_name || c.client_email} · {when(c.created_at)}</span>
          {c.comment && <span className={styles.text}>{c.comment}</span>}
          <button type="button" className={styles.button} disabled={resolving === c.id} onClick={() => toggleResolve(c.id)}>
            {c.resolved_at ? t('feedbackReopen') : t('feedbackResolve')}
          </button>
        </div>
      ))}
    </div>
  );
}
