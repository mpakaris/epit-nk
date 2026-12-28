'use client';
import { useEffect } from 'react';
import { dialogOpened } from '@/lib/feedbackBus';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import useMobile from '@/hooks/useMobile';
import Modal from '@/components/Modal';
import Sheet from '@/components/mobile/Sheet';
import { Lock } from 'lucide-react';

/**
 * Shown when a user attempts a write action in a frozen collective.
 * Desktop → Modal. Mobile → Sheet.
 *
 * Props:
 *   isOpen   boolean
 *   onClose  () => void
 *   isOwner  boolean — owner sees CTA to /elofizetes; contributors see info only
 */
export default function CollectiveSubscriptionModal({ isOpen, onClose, isOwner }) {
  useEffect(() => (isOpen ? dialogOpened() : undefined), [isOpen]);
  const t = useTranslations('collectiveModal');
  const {  } = useApp();
  const isMobile = useMobile();
  const href = `${''}/elofizetes`;

  const content = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: isMobile ? '8px 0 4px' : '24px 8px 8px', textAlign: 'center' }}>
      <div style={{ width: 60, height: 60, borderRadius: 20, background: 'rgba(183,28,28,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Lock size={26} color="#B71C1C" aria-hidden="true" />
      </div>

      <div>
        <h2 style={{ margin: '0 0 10px', fontSize: isMobile ? 20 : 22, fontWeight: 800, color: '#0E1116', letterSpacing: '-0.02em', fontFamily: "'Bricolage Grotesque', sans-serif" }}>
          {t('title')}
        </h2>
        <p style={{ margin: 0, fontSize: 14, color: '#5A5F68', lineHeight: 1.6, fontWeight: 500 }}>
          {isOwner ? t('bodyOwner') : t('bodyContributor')}
        </p>
      </div>

      {isOwner && (
        <Link
          href={href}
          onClick={onClose}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 52, borderRadius: 26, background: '#B71C1C', color: '#fff', fontSize: 15, fontWeight: 800, textDecoration: 'none', width: '100%', maxWidth: 320 }}
        >
          {t('cta')}
        </Link>
      )}

      {!isMobile && (
        <button
          type="button"
          onClick={onClose}
          style={{ width: '100%', maxWidth: 320, height: 44, border: '1.5px solid #D5D2C8', borderRadius: 22, background: 'transparent', color: '#6B7080', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
        >
          {t('dismiss')}
        </button>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <Sheet isOpen={isOpen} onClose={onClose} title={t('title')}>
        {content}
      </Sheet>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="420px">
      {content}
    </Modal>
  );
}
