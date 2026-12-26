'use client';

// The phone versions of AlertModal, ConfirmModal and Modal (components/Modal.jsx).

import { useTranslations } from 'next-intl';
import { X, Loader2 } from 'lucide-react';
import Sheet from '@/components/mobile/Sheet';

// Explicit: dialogs are rendered next to open sheets, not inside them, and must still cover them.
const Z_FORM = 300;
const Z_CONFIRM = 1100;
const Z_ALERT = 1200;

const INK = 'var(--m-ink, var(--text-primary))';
const INK_2 = 'var(--m-ink-2, var(--text-secondary))';

const BUTTON = {
  height: 60, border: 0, borderRadius: 'var(--m-r-btn, 30px)', fontSize: 16, fontWeight: 700,
  fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center',
  justifyContent: 'center', gap: 8, textDecoration: 'none', boxSizing: 'border-box',
};
const QUIET = { background: 'var(--m-sheet-btn, var(--border-subtle))', color: INK };
const PRIMARY = { background: INK, color: 'var(--m-card, var(--bg-card))' };

function Message({ icon: Icon, iconColor, iconBg, title, message }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '25px 0 4px', textAlign: 'center' }}>
      <div style={{ width: 64, height: 64, borderRadius: 'var(--m-r-card, 20px)', background: iconBg, color: iconColor, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={30} aria-hidden="true" />
      </div>
      <div>
        <p style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700, color: INK, lineHeight: 1.3 }}>{title}</p>
        {message && <p style={{ margin: 0, fontSize: 15, fontWeight: 500, color: INK_2, lineHeight: 1.5 }}>{message}</p>}
      </div>
    </div>
  );
}

function CloseButton({ onClick, disabled, label }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} style={{ ...BUTTON, ...QUIET, flex: 2 }}>
      <X size={20} aria-hidden="true" />
    </button>
  );
}

export function AlertSheet({ onClose, title, action, ...message }) {
  const t = useTranslations('common');
  const primary = { ...BUTTON, ...PRIMARY, flex: 10 };

  const footer = (
    <div style={{ display: 'flex', gap: 10 }}>
      {action ? (
        <>
          <CloseButton onClick={onClose} label={t('close')} />
          {action.onClick
            ? <button type="button" onClick={action.onClick} style={primary}>{action.label}</button>
            : <a href={action.href} style={primary}>{action.label}</a>}
        </>
      ) : (
        <button type="button" onClick={onClose} style={primary}>{t('ok')}</button>
      )}
    </div>
  );

  return (
    <Sheet onClose={onClose} ariaLabel={title} footer={footer} zIndex={Z_ALERT}>
      <Message title={title} {...message} />
    </Sheet>
  );
}

export function ConfirmSheet({ onClose, onConfirm, loading, title, confirmLabel, cancelLabel, confirmStyle, ...message }) {
  const footer = (
    <div style={{ display: 'flex', gap: 10 }}>
      <CloseButton onClick={onClose} disabled={loading} label={cancelLabel} />
      <button
        type="button"
        onClick={onConfirm}
        disabled={loading}
        style={{ ...BUTTON, background: 'var(--m-danger, var(--danger))', color: 'var(--m-card, var(--bg-card))', flex: 10, ...confirmStyle }}
      >
        {loading && <Loader2 size={18} aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }} />}
        {confirmLabel}
      </button>
    </div>
  );

  return (
    <Sheet onClose={loading ? undefined : onClose} ariaLabel={title} footer={footer} zIndex={Z_CONFIRM}>
      <Message title={title} {...message} />
    </Sheet>
  );
}

// A form or longer content. A tap beside it does not close it, so typed text is not lost: only the X does.
export function FormSheet({ onClose, title, headerRight, hideClose, maxHeight, children }) {
  const t = useTranslations('common');

  return (
    <Sheet ariaLabel={title} maxHeight={maxHeight} zIndex={Z_FORM} gap={0}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 0 16px', flexShrink: 0 }}>
        <span style={{ flex: 1, fontSize: 22, fontWeight: 700, lineHeight: 1.15, color: INK }}>{title}</span>
        {headerRight}
        {!hideClose && (
          <button type="button" onClick={onClose} aria-label={t('close')} style={{ ...BUTTON, ...QUIET, width: 44, height: 44, flexShrink: 0, borderRadius: 22 }}>
            <X size={20} aria-hidden="true" />
          </button>
        )}
      </div>
      {/* Its own block, so the content keeps its margins instead of becoming flex items */}
      <div style={{ flexShrink: 0 }}>{children}</div>
    </Sheet>
  );
}
