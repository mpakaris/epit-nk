'use client';

import { useTranslations } from 'next-intl';

// Shown in place of a client picker to collective members
export default function ClientOwnerOnly({ clientName, style }) {
  const t = useTranslations('mobilePods');
  return (
    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, fontSize: 13, fontWeight: 600, opacity: 0.85, ...style }}>
      {clientName && <b style={{ fontSize: 15 }}>{clientName}</b>}
      {t('pipeline.clientOwnerOnly')}
    </span>
  );
}
