'use client';

// The one place that shows app-wide messages. Screens use useFeedback(); failures that no
// screen handles arrive from apiFetch. See docs/design/feedback.md.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { AlertModal } from '@/components/Modal';
import UpgradeModal from '@/components/UpgradeModal';
import CollectiveSubscriptionModal from '@/components/CollectiveSubscriptionModal';
import { connectFeedback } from '@/lib/feedbackBus';
import UploadStatus from '@/components/feedback/UploadStatus';

const FeedbackContext = createContext(null);
export const useFeedback = () => useContext(FeedbackContext);

export default function FeedbackProvider({ children }) {
  const t = useTranslations('feedback');
  const [notice, setNotice] = useState(null);

  // The first failure wins: one outage must not stack dialogs.
  const show = useCallback(next => setNotice(current => current || next), []);
  const close = useCallback(() => setNotice(null), []);

  const api = useMemo(() => ({
    success: (message) => setNotice({ variant: 'success', message }),
    warning: (message) => show({ variant: 'warning', message }),
    error: (error) => show({ variant: 'error', message: typeof error === 'string' ? error : error?.message || t('rejected') }),
  }), [show, t]);

  useEffect(() => connectFeedback(
    (error) => show({ variant: error.kind === 'ownerOnly' ? 'warning' : 'error', message: error.message, kind: error.kind }),
    (key) => t(key),
  ), [show, t]);

  const kind = notice?.kind;
  const gate = kind === 'readonly' || kind === 'frozen';

  return (
    <FeedbackContext.Provider value={api}>
      {children}
      <UploadStatus />
      <AlertModal
        isOpen={!!notice && !gate}
        onClose={close}
        variant={notice?.variant}
        message={notice?.message}
        action={kind === 'auth' ? { label: t('signIn'), href: '/login' } : undefined}
      />
      {kind === 'readonly' && <UpgradeModal isOpen mode="readOnly" onClose={close} />}
      {kind === 'frozen' && <CollectiveSubscriptionModal isOpen isOwner={false} onClose={close} />}
    </FeedbackContext.Provider>
  );
}
