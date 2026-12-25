'use client';

import { useTranslations } from 'next-intl';
import useClientRights from '@/hooks/useClientRights';
import { useApp } from '@/context/AppContext';

// Picks one of your clients as the recipient of a pre-check; the choice becomes the project's client
export default function PreCheckClientSelect({ collectiveId, value, onChoose, style }) {
  const canSet = useClientRights(collectiveId);
  const t = useTranslations('mobilePods');
  const { clients = [], currentUser, isDemoMode } = useApp();
  const own = clients.filter(c => !c.deleted_at && c.email && (isDemoMode || c.owner_id === currentUser?.id));
  if (!canSet || !own.length) return null;
  return (
    <select value={value} aria-label={t('pipeline.client')} style={style}
      onChange={e => onChoose(own.find(c => c.id === e.target.value) || null)}>
      <option value="">{t('pipeline.clientChoose')}</option>
      {own.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );
}
