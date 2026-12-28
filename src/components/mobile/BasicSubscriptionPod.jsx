'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { AlertModal } from '@/components/Modal';
import Sheet from '@/components/mobile/Sheet';
import { useBasicSubscription } from '@/hooks/useBasicSubscription';
import { formatDate } from '@/lib/constants';
import styles from './BasicSubscriptionPod.module.css';

/** Basic plan status with cancel / resume. `teams` are the paid collectives a cancel would end. */
export default function BasicSubscriptionPod({ reloadKey, teams, onChanged }) {
  const t = useTranslations('profile');
  const [confirm, setConfirm] = useState(false);
  const { sub, busy, warning, clearWarning, cancel, resume } = useBasicSubscription(true, reloadKey, onChanged, t);
  if (!sub) return null;

  const names = teams.map(c => c.name).join(', ');
  const line = sub.isCancelled
    ? (sub.activeUntil ? t('scheduledCancelNote', { date: formatDate(sub.activeUntil) }) : t('scheduledCancelNoDate'))
    : (sub.renewsAt ? t('subNextRenewal', { date: formatDate(sub.renewsAt) }) : t('subRenewsMonthly'));

  return (
    <div className={styles.pod}>
      <b className={styles.title}>{t('basicSubscriptionTitle')}</b>
      <span>{line}</span>
      {sub.isCancelled && <span>{t('basicResumeFirst')}</span>}
      <button type="button" className={sub.isCancelled ? styles.primary : styles.danger} disabled={busy} onClick={() => (sub.isCancelled ? resume() : setConfirm(true))}>
        {sub.isCancelled
          ? (busy ? t('subResumingBtn') : t('subResumeBtn'))
          : (busy ? t('cancelingBtn') : t('cancelSubscriptionBtn'))}
      </button>
      <Sheet
        isOpen={confirm}
        onClose={() => setConfirm(false)}
        title={t('cancelSubscriptionBtn')}
        footer={(
          <div className={styles.footer}>
            <button type="button" className={styles.danger} onClick={() => { setConfirm(false); cancel(); }}>{t('cancelSubscriptionBtn')}</button>
            <button type="button" className={styles.plain} onClick={() => setConfirm(false)}>{t('keepSubscriptionBtn')}</button>
          </div>
        )}
      >
        <p className={styles.body}>{t('basicCancelBody')}{names ? ` ${t('basicCancelTeams', { names })}` : ''}</p>
      </Sheet>
      <AlertModal isOpen={!!warning} onClose={clearWarning} variant="warning" message={warning} />
    </div>
  );
}
