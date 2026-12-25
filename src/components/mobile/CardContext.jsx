'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';

// On a create page opened from a project card: which project and workspace the document goes into
export default function CardContext() {
  const t = useTranslations('mobilePods');
  const params = useSearchParams();
  const { collectives = [] } = useApp();
  if (params.get('from') !== 'card') return null;

  const ws = params.get('ws');
  const workspace = !ws || ws === 'personal' ? t('personal') : collectives.find(c => c.collective_id === ws)?.name;
  const rows = [[t('pipeline.step.project'), params.get('title')], [t('workspace'), workspace]].filter(([, value]) => value);

  return (
    <dl style={{ position: 'relative', margin: 0, padding: '10px 14px', borderRadius: 18, background: 'rgba(255,255,255,0.16)', color: '#fff', display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 12, rowGap: 4, fontSize: 14 }}>
      {rows.map(([label, value]) => (
        <div key={label} style={{ display: 'contents' }}>
          <dt style={{ fontWeight: 600, opacity: 0.8 }}>{label}</dt>
          <dd style={{ margin: 0, fontWeight: 700, overflowWrap: 'anywhere' }}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
