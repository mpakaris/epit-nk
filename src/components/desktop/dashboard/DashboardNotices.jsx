'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AlertTriangle, ArrowRightLeft, UsersRound } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { apiFetch } from '@/lib/apiFetch';

function Notice({ icon: Icon, title, meta, label, onClick }) {
  return (
    <button type="button" className="dk-note" onClick={onClick}>
      <Icon size={20} aria-hidden="true" />
      <b>{title}</b>
      <span className="dk-m">{meta}</span>
      <span className="dk-btn dk-btn-dark">{label}</span>
    </button>
  );
}

// Payment grace period, collective invitations and transfer requests
export default function DashboardNotices() {
  const t = useTranslations('dashboard');
  const router = useRouter();
  const { currentUser, isDemoMode } = useApp();
  const [invitations, setInvitations] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (isDemoMode) return;
    apiFetch('/api/collectives/my-invitations')
      .then(r => (r.ok ? r.json() : null))
      .then(d => d && setInvitations(d.invitations || []))
      .catch(() => {});
    apiFetch('/api/transfer-requests')
      .then(r => (r.ok ? r.json() : null))
      .then(d => d && setTransfers(d.requests || []))
      .catch(() => {});
  }, [isDemoMode]);

  const go = (path) => () => router.push(`${isDemoMode ? '/demo' : ''}${path}`);
  const grace = currentUser?.subscription_grace_until;
  const daysLeft = grace ? Math.ceil((new Date(grace) - now) / 86400000) : 0;
  if (daysLeft <= 0 && !invitations.length && !transfers.length) return null;

  return (
    <div style={{ flex: 'none', display: 'flex', gap: 12 }}>
      {daysLeft > 0 && (
        <Notice icon={AlertTriangle} title={t('graceWarningTitle')} meta={t('graceWarningMsg', { days: daysLeft })}
          label={t('graceWarningBtn')} onClick={go('/elofizetes')} />
      )}
      {invitations.length > 0 && (
        <Notice icon={UsersRound} label={t('view')} onClick={go('/kollektivak')}
          title={invitations.length === 1 ? t('invitedSingle', { name: invitations[0].collective_name }) : t('invitedMultiple', { count: invitations.length })}
          meta={invitations.length === 1 ? t('invitedBy', { name: invitations[0].inviter_name || t('unknown') }) : invitations.map(i => i.collective_name).join(', ')} />
      )}
      {transfers.length > 0 && (
        <Notice icon={ArrowRightLeft} label={t('view')} onClick={go('/kollektivak')}
          title={transfers.length === 1 ? t('transferSingle', { title: transfers[0].document_title }) : t('transferMultiple', { count: transfers.length })}
          meta={transfers.map(r => r.requester?.display_name || t('unknown')).join(', ')} />
      )}
    </div>
  );
}
