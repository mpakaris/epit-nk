'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { useTransferRequests } from '@/hooks/useTransferRequests';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import TransferToCollectiveModal from '@/components/TransferToCollectiveModal';
import { AlertModal } from '@/components/Modal';

/**
 * Transfer to a collective, and revoking a pending request, for a mobile detail page.
 * `action` is null when neither applies; put `element` anywhere in the page.
 */
export function useDocumentTransfer({ documentType, doc, onUpgrade }) {
  const t = useTranslations('mobilePods');
  const tp = useTranslations('projects');
  const router = useRouter();
  const { currentUser, collectives, isDemoMode, dataReady, refreshSupabaseData } = useApp();
  const { allowed } = useFeatureGate('collective_access', { inCollective: false });
  const { outgoingTransfers, addTransfer, retractTransfer } = useTransferRequests({ dataReady, isDemoMode });

  const [open, setOpen] = useState(false);
  const [moved, setMoved] = useState(false);
  const [alert, setAlert] = useState(null);

  const pending = doc && outgoingTransfers.find(r => r.document_id === doc.id);
  const isOwner = !!doc && (doc.owner_id === currentUser?.id || doc.created_by === currentUser?.id);
  const canTransfer = isOwner && !pending && !doc.collective_id && !doc.is_seed && !doc.is_read_only
    && (collectives || []).length > 0 && !isDemoMode;

  const revoke = async () => {
    try {
      await retractTransfer(pending.id);
      setAlert({ variant: 'success', title: tp('retractedTitle'), message: tp('retractedMsg') });
    } catch (e) {
      setAlert({ variant: 'error', message: e.message });
    }
  };

  const close = () => {
    setOpen(false);
    // A moved document left this workspace, so the page can no longer show it
    if (moved) { refreshSupabaseData(); router.push('/dashboard'); }
  };

  let action = null;
  if (pending) action = { type: 'revoke', label: t('revokeAction'), run: revoke };
  else if (canTransfer) {
    action = { type: 'transfer', label: t('transferAction'), run: () => (allowed ? setOpen(true) : onUpgrade?.()) };
  }

  const element = (
    <>
      {open && (
        <TransferToCollectiveModal
          isOpen
          onClose={close}
          documentType={documentType}
          documentId={doc?.id}
          documentTitle={doc?.title || doc?.name || ''}
          onSuccess={(result) => (result.moved ? setMoved(true) : result.request && addTransfer(result.request))}
        />
      )}
      {alert && <AlertModal isOpen variant={alert.variant} title={alert.title} message={alert.message} onClose={() => setAlert(null)} />}
    </>
  );

  return { action, element };
}
