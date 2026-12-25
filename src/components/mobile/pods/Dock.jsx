'use client';

import { useTranslations } from 'next-intl';

/**
 * The floating "+" button, bottom right, in thumb reach. It takes the open workspace's colour.
 * Navigation is the header logo (home) and the dashboard tiles.
 */
export default function Dock({ onCreatePress, activePodColor, activePodName }) {
  const t = useTranslations('mobilePods');
  // The workspace's main colour; the ring keeps it visible on both the light page and the dark pod
  const background = activePodColor?.bg || activePodColor?.plusBg || 'var(--m-ink)';
  const color = activePodColor?.fg || activePodColor?.plusFg || '#FFFFFF';

  return (
    <button
      type="button"
      onClick={onCreatePress}
      aria-label={`${t('createNew')}: ${activePodName || ''}`}
      style={{
        position: 'fixed', zIndex: 20,
        right: 'calc(env(safe-area-inset-right) + 16px)',
        bottom: 'calc(env(safe-area-inset-bottom) + 16px)',
        width: 58, height: 58, borderRadius: 29,
        border: '3px solid var(--m-canvas)', boxSizing: 'border-box',
        background, color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 12px 24px -8px rgba(14,17,22,0.55)',
        transition: 'background .4s',
        cursor: 'pointer',
      }}
    >
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </button>
  );
}
