'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import useMobile from '@/hooks/useMobile';
import Modal, { AlertModal } from '@/components/Modal';
import Sheet from '@/components/mobile/Sheet';
import { dismissUploadStatus, getUploadPhase, subscribeUploads } from '@/lib/uploadStatus';

const noop = () => {};
const serverPhase = () => 'idle';

export default function UploadStatus() {
  const t = useTranslations('uploadStatus');
  const isMobile = useMobile();
  const phase = useSyncExternalStore(subscribeUploads, getUploadPhase, serverPhase);
  const uploading = phase === 'uploading';

  // The browser asks before the page is closed or reloaded mid-upload.
  useEffect(() => {
    if (!uploading) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);

  if (phase === 'idle') return null;
  if (phase === 'done') {
    return <AlertModal isOpen variant="success" title={t('doneTitle')} message={t('doneBody')} onClose={dismissUploadStatus} />;
  }

  const title = t('uploadingTitle');
  const body = (
    <div role="status" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '12px 0', textAlign: 'center' }}>
      <Loader2 size={40} className="animate-spin" aria-hidden="true" />
      <strong style={{ fontSize: 19 }}>{title}</strong>
      <span style={{ fontSize: 15 }}>{t('uploadingBody')}</span>
    </div>
  );

  // No way to close it: it leaves when the upload ends.
  if (isMobile) return <Sheet ariaLabel={title} zIndex={1000} persistent>{body}</Sheet>;
  return <Modal isOpen hideClose persistent maxWidth={420} onClose={noop}>{body}</Modal>;
}
