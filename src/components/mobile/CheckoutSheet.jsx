'use client';

import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import Sheet, { SheetHandle } from '@/components/mobile/Sheet';

/** The payment window on phones. `checkout` comes from useCreemCheckout. */
export default function CheckoutSheet({ checkout }) {
  const { isOpen, session, setContainer, close } = checkout;
  const t = useTranslations('subscription');
  const tc = useTranslations('common');
  if (!isOpen) return null;

  return (
    <Sheet onClose={close} ariaLabel={t('securePayment')} variant="flex" height="92svh" zIndex={200} persistent>
      <div style={{ flexShrink: 0, padding: '10px 16px 6px' }}>
        <SheetHandle />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--m-ink)' }}>{t('securePayment')}</span>
          <button type="button" onClick={close} aria-label={tc('close')} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: 'var(--m-canvas)', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <X size={20} />
          </button>
        </div>
      </div>
      {session.applePayUrl && (
        <div style={{ flexShrink: 0, padding: '4px 16px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <a href={session.applePayUrl} target="_blank" rel="noopener" style={{ minHeight: 48, borderRadius: 'var(--m-r-pill, 24px)', background: 'var(--m-ink)', color: 'var(--m-sheet)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, textDecoration: 'none' }}>
            {t('payApplePay')}
          </a>
          <span style={{ fontSize: 13, color: 'var(--m-ink)', opacity: 0.65, textAlign: 'center' }}>{t('payApplePayHint')}</span>
        </div>
      )}
      {/* Creem's embed puts its payment form in here */}
      <div ref={setContainer} style={{ flex: 1, minHeight: 0 }} />
    </Sheet>
  );
}
