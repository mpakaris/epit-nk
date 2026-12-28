'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { AlertModal, ConfirmModal } from '@/components/Modal';
import { useBasicSubscription } from '@/hooks/useBasicSubscription';
import { formatDate } from '@/lib/constants';

/** Basic plan status with cancel / resume. `teams` are the paid collectives a cancel would end. */
export default function BasicSubscriptionCard({ reloadKey, teams, onChanged }) {
  const t = useTranslations('profile');
  const [confirm, setConfirm] = useState(false);
  const { sub, busy, warning, clearWarning, cancel, resume } = useBasicSubscription(true, reloadKey, onChanged, t);
  if (!sub) return null;

  const names = teams.map(c => c.name).join(', ');
  const line = sub.isCancelled
    ? (sub.activeUntil ? t('scheduledCancelNote', { date: formatDate(sub.activeUntil) }) : t('scheduledCancelNoDate'))
    : (sub.renewsAt ? t('subNextRenewal', { date: formatDate(sub.renewsAt) }) : t('subRenewsMonthly'));

  return (
    <div className="dk-card" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 16 }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 800 }}>{t('basicSubscriptionTitle')}</div>
        <div>{line}</div>
        {sub.isCancelled && <div>{t('basicResumeFirst')}</div>}
      </div>
      <button type="button" className="dk-btn dk-btn-dark" disabled={busy} onClick={() => (sub.isCancelled ? resume() : setConfirm(true))}>
        {sub.isCancelled
          ? (busy ? t('subResumingBtn') : t('subResumeBtn'))
          : (busy ? t('cancelingBtn') : t('cancelSubscriptionBtn'))}
      </button>
      <ConfirmModal
        isOpen={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); cancel(); }}
        title={t('cancelSubscriptionBtn')}
        message={names ? `${t('basicCancelBody')} ${t('basicCancelTeams', { names })}` : t('basicCancelBody')}
        confirmLabel={t('cancelSubscriptionBtn')}
        cancelLabel={t('keepSubscriptionBtn')}
      />
      <AlertModal isOpen={!!warning} onClose={clearWarning} variant="warning" message={warning} />
    </div>
  );
}
