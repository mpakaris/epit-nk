'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import Sheet from '@/components/mobile/Sheet';

export default function SubscriptionSuccessSheet({ isOpen, onClose, tier }) {
  const t = useTranslations('subscription');
  const firedRef = useRef(false);

  useEffect(() => {
    if (!isOpen || firedRef.current) return;
    firedRef.current = true;

    import('canvas-confetti').then(({ default: confetti }) => {
      const end = Date.now() + 2800;
      const colors = ['#6D3FD1', '#B45309', '#0A7F72', '#2F5BFF', '#FF8A2B', '#fff'];

      (function fire() {
        confetti({
          particleCount: 7,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          colors,
          zIndex: 9999,
        });
        confetti({
          particleCount: 7,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          colors,
          zIndex: 9999,
        });
        if (Date.now() < end) requestAnimationFrame(fire);
      })();
    });
  }, [isOpen]);

  // Reset flag when closed so it can fire again if reopened
  useEffect(() => {
    if (!isOpen) firedRef.current = false;
  }, [isOpen]);

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      zIndex={200}
      maxHeight="72svh"
      footer={
        <button
          onClick={onClose}
          style={{
            width: '100%', height: 60, border: 0, borderRadius: 30,
            background: '#6D3FD1', color: '#fff',
            fontSize: 17, fontWeight: 700, cursor: 'pointer',
          }}
        >
          {t('successSheetCta')}
        </button>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '8px 0 4px', textAlign: 'center' }}>

        {/* Trophy icon */}
        <div style={{
          width: 80, height: 80, borderRadius: 40,
          background: 'linear-gradient(135deg, #FDE68A, #F59E0B)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 8px 24px -6px rgba(245,158,11,0.5)',
        }}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#78350F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9H4a2 2 0 010-4h2M18 9h2a2 2 0 000-4h-2M6 9v6a6 6 0 0012 0V9M6 9h12M9 21h6M12 21v-6"/>
          </svg>
        </div>

        {/* Title */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{
            fontFamily: "'Bricolage Grotesque', sans-serif",
            fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em',
            color: '#0E1116', lineHeight: 1.1,
          }}>
            {t('successSheetTitle')}
          </span>
          <span style={{ fontSize: 16, fontWeight: 700, color: '#6D3FD1' }}>
            {t(tier === 'basic' ? 'successSheetSubtitleBasic' : 'successSheetSubtitle')}
          </span>
        </div>

        {/* Body */}
        <p style={{
          fontSize: 15, fontWeight: 500, color: '#5A5F68',
          lineHeight: 1.6, margin: 0, maxWidth: 320,
        }}>
          {t(tier === 'basic' ? 'successSheetBodyBasic' : 'successSheetBody')}
        </p>

      </div>
    </Sheet>
  );
}
