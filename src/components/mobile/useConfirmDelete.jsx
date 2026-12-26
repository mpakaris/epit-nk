'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ConfirmModal } from '@/components/Modal';

/**
 * Every delete asks first. Call askDelete(run, options) in place of deleting,
 * and render confirmDialog once, outside any Sheet or link.
 * options: name (shown as "Delete <name>?"), or message; title and confirmLabel.
 */
export default function useConfirmDelete() {
  const tc = useTranslations('common');
  const tM = useTranslations('mobilePods');
  const [pending, setPending] = useState(null);
  const askDelete = (run, options = {}) => setPending({ run, ...options });
  const confirmDialog = (
    <ConfirmModal
      isOpen={!!pending}
      onClose={() => setPending(null)}
      onConfirm={() => pending.run()}
      title={pending?.title ?? tc('delete')}
      message={pending && (pending.message ?? tM('itemsDeleteConfirmMsg', { name: pending.name }))}
      confirmLabel={pending?.confirmLabel}
    />
  );
  return { askDelete, confirmDialog };
}
