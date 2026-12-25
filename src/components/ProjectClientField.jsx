'use client';

import { useTranslations } from 'next-intl';
import { Lock } from 'lucide-react';

// Read-only client of a document whose project already has one
export default function ProjectClientField({ client, className, style }) {
  const t = useTranslations('mobilePods');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
      <div className={className} style={{ display: 'flex', alignItems: 'center', gap: 8, ...style }}>
        <Lock size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{[client.name, client.email].filter(Boolean).join(' · ')}</span>
      </div>
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>{t('pipeline.clientFromProject')}</span>
    </div>
  );
}
