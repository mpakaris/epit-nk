'use client';

import { useTranslations } from 'next-intl';
import Sheet from '@/components/mobile/Sheet';

// ── Shared layout ─────────────────────────────────────────────────────────────

function StatusSheet({ isOpen, onClose, icon, ctaLabel, ctaColor = '#0E1116', children }) {
  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      zIndex={200}
      maxHeight="68svh"
      footer={
        <button
          onClick={onClose}
          style={{
            width: '100%', height: 60, border: 0, borderRadius: 30,
            background: ctaColor, color: '#fff',
            fontSize: 17, fontWeight: 700, cursor: 'pointer',
          }}
        >
          {ctaLabel}
        </button>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '8px 0 4px', textAlign: 'center' }}>
        {icon}
        {children}
      </div>
    </Sheet>
  );
}

// ── Cancel success sheet ──────────────────────────────────────────────────────

export function SubscriptionCanceledSheet({ isOpen, onClose, accessUntil }) {
  const t = useTranslations('profile');

  return (
    <StatusSheet
      isOpen={isOpen}
      onClose={onClose}
      ctaLabel={t('cancelSheetCta')}
      ctaColor="#44413B"
      icon={
        <div style={{
          width: 80, height: 80, borderRadius: 40,
          background: 'linear-gradient(135deg, #E2E8F0, #CBD5E1)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 8px 24px -6px rgba(100,116,139,0.35)',
        }}>
          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>
          </svg>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{
          fontFamily: "'Bricolage Grotesque', sans-serif",
          fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em',
          color: '#0E1116', lineHeight: 1.1,
        }}>
          {t('cancelSheetTitle')}
        </span>
        <span style={{ fontSize: 15, fontWeight: 700, color: '#78716C' }}>
          {t('cancelSheetSubtitle')}
        </span>
      </div>

      <p style={{ fontSize: 15, fontWeight: 500, color: '#5A5F68', lineHeight: 1.6, margin: 0, maxWidth: 300 }}>
        {t('cancelSheetBody')}
      </p>

      {accessUntil && (
        <div style={{
          padding: '10px 18px', borderRadius: 16,
          background: '#FFF7ED', border: '1px solid #FED7AA',
          fontSize: 13, fontWeight: 700, color: '#92400E',
        }}>
          {t('cancelSheetUntil', { date: accessUntil })}
        </div>
      )}
    </StatusSheet>
  );
}

// ── Resume success sheet ──────────────────────────────────────────────────────

export function SubscriptionResumedSheet({ isOpen, onClose }) {
  const t = useTranslations('profile');

  return (
    <StatusSheet
      isOpen={isOpen}
      onClose={onClose}
      ctaLabel={t('resumeSheetCta')}
      ctaColor="#6D3FD1"
      icon={
        <div style={{
          width: 80, height: 80, borderRadius: 40,
          background: 'linear-gradient(135deg, #EDE9FE, #DDD6FE)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 8px 24px -6px rgba(109,63,209,0.35)',
        }}>
          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#6D3FD1" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="23 4 23 10 17 10"/>
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
          </svg>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{
          fontFamily: "'Bricolage Grotesque', sans-serif",
          fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em',
          color: '#0E1116', lineHeight: 1.1,
        }}>
          {t('resumeSheetTitle')}
        </span>
        <span style={{ fontSize: 15, fontWeight: 700, color: '#6D3FD1' }}>
          {t('resumeSheetSubtitle')}
        </span>
      </div>

      <p style={{ fontSize: 15, fontWeight: 500, color: '#5A5F68', lineHeight: 1.6, margin: 0, maxWidth: 300 }}>
        {t('resumeSheetBody')}
      </p>
    </StatusSheet>
  );
}
