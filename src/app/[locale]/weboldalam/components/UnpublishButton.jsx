'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ConfirmModal } from '@/components/Modal';
import { apiFetch } from '@/lib/apiFetch';

// Takes the public page offline, after a confirmation. Each screen passes its own look.
export default function UnpublishButton({ onDone, className, style }) {
  const t = useTranslations('website');
  const [asking, setAsking] = useState(false);

  const unpublish = async () => {
    const res = await apiFetch('/api/website', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'unpublish' }),
    });
    if (res.ok) onDone();
  };

  return (
    <>
      <button type="button" className={className} style={style} onClick={() => setAsking(true)}>
        {t('unpublishButton')}
      </button>
      <ConfirmModal isOpen={asking} onClose={() => setAsking(false)} onConfirm={unpublish}
        message={t('unpublishConfirm')} confirmLabel={t('unpublishButton')} />
    </>
  );
}
