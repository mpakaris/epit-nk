'use client';

import { useTranslations } from 'next-intl';
import Modal from '@/components/Modal';

/** The payment window on desktop. `checkout` comes from useCreemCheckout. */
export default function CheckoutDialog({ checkout }) {
  const { isOpen, session, setContainer, close } = checkout;
  const t = useTranslations('subscription');

  return (
    <Modal isOpen={isOpen} onClose={close} title={t('securePayment')} maxWidth="860px" maxHeight="92vh" persistent>
      {isOpen && (
        <div style={{ margin: '0 -1.5rem -1.5rem', height: 'calc(88vh - 90px)', borderTop: '1px solid var(--border-subtle)', overflow: 'hidden', display: 'flex', flexDirection: 'column', borderBottomLeftRadius: 'var(--radius-xl)', borderBottomRightRadius: 'var(--radius-xl)' }}>
          {session.applePayUrl && (
            <div style={{ flexShrink: 0, padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t('payApplePayHint')}</span>
              <a className="dk-btn" href={session.applePayUrl} target="_blank" rel="noopener">{t('payApplePay')}</a>
            </div>
          )}
          <div ref={setContainer} style={{ flex: 1, minHeight: 0 }} />
        </div>
      )}
    </Modal>
  );
}
