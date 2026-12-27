'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import useMobile from '@/hooks/useMobile';
import { useApp } from '@/context/AppContext';
import { getEffectiveTier } from '@/lib/featureGates';
import Modal from '@/components/Modal.jsx';
import Sheet from '@/components/mobile/Sheet.jsx';

const LOCK_ICON = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="11" width="18" height="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const STAR_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

/**
 * Upgrade gate component. Two usage modes:
 *
 * SELF-CONTAINED (default) — renders its own trigger button that opens the overlay:
 *   <UpgradePrompt target="premium" variant="inline" />
 *   <UpgradePrompt target="premium" variant="button" />
 *
 * CONTROLLED — no trigger rendered; parent controls open state.
 * Use this when you want an existing button to open the upgrade overlay:
 *   const [open, setOpen] = useState(false);
 *   <MyButton onClick={allowed ? doThing : () => setOpen(true)} />
 *   <UpgradePrompt target="premium" isOpen={open} onClose={() => setOpen(false)} />
 *
 * @param {'basic' | 'premium'} target   — required tier
 * @param {'inline' | 'button'}  variant  — self-contained mode only
 * @param {boolean}  [isOpen]   — controlled mode: open state
 * @param {function} [onClose]  — controlled mode: close handler
 */
export default function UpgradePrompt({ target = 'premium', variant = 'inline', isOpen, onClose, color }) {
  const [selfOpen, setSelfOpen] = useState(false);
  const t  = useTranslations('upgrade');
  const tc = useTranslations('common');
  const { currentUser } = useApp();
  const isMobile = useMobile();
  const router = useRouter();

  // Controlled mode: isOpen/onClose are provided by parent
  const controlled = isOpen !== undefined;
  const open    = controlled ? isOpen    : selfOpen;

  const isBasic = target === 'basic';
  const accentColor = color || (isBasic ? '#1E40AF' : '#5B21B6');
  const accentBg    = `${accentColor}22`;
  const tierLabel   = isBasic ? t('promptCtaBasic') : t('promptCtaPremium');

  const effectiveTier     = getEffectiveTier(currentUser);
  const currentTierLabel  = t(`tierLabels.${effectiveTier}`);
  const targetTierLabel   = t(`tierLabels.${target}`);
  const msg  = t('promptMsg',  { currentTierLabel });
  const body = t('promptBody', { targetTierLabel });

  const handleClose = () => controlled ? onClose() : setSelfOpen(false);
  const handleCta   = () => { handleClose(); router.push('/elofizetes'); };

  // ── Shared body ───────────────────────────────────────────────────────────
  const sharedBody = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
      <div style={{ width: 64, height: 64, borderRadius: 20, background: accentBg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: accentColor }}>
        {STAR_ICON}
      </div>
      <div>
        <p style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 700, color: '#0E1116', lineHeight: 1.3 }}>{msg}</p>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: '#5A5F68', lineHeight: 1.5 }}>{body}</p>
      </div>
    </div>
  );

  // ── Overlay ───────────────────────────────────────────────────────────────
  const overlay = isMobile ? (
    <Sheet
      isOpen={open}
      onClose={handleClose}
      footer={
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            onClick={handleClose}
            style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            aria-label={tc('cancel')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
          <button
            type="button"
            onClick={handleCta}
            style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: accentColor, color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
          >
            {tierLabel}
          </button>
        </div>
      }
    >
      <div style={{ paddingTop: 25 }}>{sharedBody}</div>
    </Sheet>
  ) : open ? createPortal(
    // Outside the header: a trigger inside a header would otherwise trap the overlay
    <Modal isOpen={open} onClose={handleClose} title={tierLabel} maxWidth={420}>
      <div style={{ padding: '8px 0 16px' }}>
        {sharedBody}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 24 }}>
          <button onClick={handleCta} style={{ height: 52, border: 0, borderRadius: 26, background: accentColor, color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', width: '100%' }}>
            {tierLabel}
          </button>
          <button onClick={handleClose} style={{ height: 44, border: 0, borderRadius: 22, background: '#F1F1F3', color: '#0E1116', fontSize: 14, fontWeight: 600, cursor: 'pointer', width: '100%' }}>
            {tc('cancel')}
          </button>
        </div>
      </div>
    </Modal>,
    document.querySelector('.dk-root') || document.body,
  ) : null;

  // Controlled mode: only render the overlay, no trigger
  if (controlled) return overlay;

  // ── Self-contained: trigger + overlay ────────────────────────────────────
  const trigger = variant === 'button' ? (
    <button
      onClick={() => setSelfOpen(true)}
      title={msg}
      style={{ width: 44, height: 44, border: 0, borderRadius: 12, background: accentBg, color: accentColor, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
    >
      {LOCK_ICON}
    </button>
  ) : (
    <button
      onClick={() => setSelfOpen(true)}
      style={{ display: 'flex', alignItems: 'center', gap: 8, height: 44, padding: '0 16px', border: `1.5px solid ${accentColor}22`, borderRadius: 22, background: accentBg, color: accentColor, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
    >
      <span style={{ display: 'flex', flexShrink: 0 }}>{LOCK_ICON}</span>
      {tierLabel}
    </button>
  );

  return (
    <>
      {trigger}
      {overlay}
    </>
  );
}
