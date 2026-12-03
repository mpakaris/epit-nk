'use client';

/**
 * SheetFooterActions — smart footer layout for Sheet components.
 *
 * Layouts:
 *   primary only              → full-width tall button
 *   primary + secondary       → 50:50 row, same height
 *   primary + danger          → danger = small icon pill, primary flex:1
 *   primary + secondary + danger → icon pill + two 50:50 buttons
 *
 * Props for primary / secondary / danger:
 *   label     string
 *   onClick   function
 *   disabled  boolean
 *   loading   boolean  — shows '…' instead of label
 */

const H_PRIMARY   = 60;
const H_SECONDARY = 54;
const RADIUS      = 30;

const BASE = {
  border: 0, cursor: 'pointer', fontFamily: "'Plus Jakarta Sans', sans-serif",
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  flexShrink: 0,
};

function PrimaryBtn({ label, onClick, disabled, loading }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{ ...BASE, flex: 1, height: H_PRIMARY, borderRadius: RADIUS, fontSize: 17, fontWeight: 700, background: disabled ? '#B9B5AA' : 'var(--m-offer, #6D3FD1)', color: '#fff', cursor: disabled ? 'default' : 'pointer' }}
    >
      {loading ? '…' : label}
    </button>
  );
}

function SecondaryBtn({ label, onClick, disabled, loading }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{ ...BASE, flex: 1, height: H_SECONDARY, borderRadius: RADIUS - 3, fontSize: 15, fontWeight: 700, background: '#F1F1F3', color: 'var(--m-ink, #0E1116)', opacity: disabled ? 0.5 : 1, cursor: disabled ? 'default' : 'pointer' }}
    >
      {loading ? '…' : label}
    </button>
  );
}

function DangerBtn({ onClick, disabled, loading }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label="Törlés"
      style={{ ...BASE, width: 60, height: H_PRIMARY, borderRadius: RADIUS, background: '#FDECEC', color: '#B71C1C', cursor: disabled ? 'default' : 'pointer' }}
    >
      {loading
        ? <span style={{ fontSize: 18 }}>…</span>
        : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>
          </svg>
        )
      }
    </button>
  );
}

export default function SheetFooterActions({ primary, secondary, danger }) {
  const hasDanger    = !!danger;
  const hasSecondary = !!secondary;

  if (!primary) return null;

  if (!hasDanger && !hasSecondary) {
    return <PrimaryBtn {...primary} />;
  }

  if (hasDanger && !hasSecondary) {
    return (
      <div style={{ display: 'flex', gap: 10 }}>
        <DangerBtn {...danger} />
        <PrimaryBtn {...primary} />
      </div>
    );
  }

  if (!hasDanger && hasSecondary) {
    return (
      <div style={{ display: 'flex', gap: 10 }}>
        <SecondaryBtn {...secondary} />
        <PrimaryBtn {...primary} />
      </div>
    );
  }

  // primary + secondary + danger
  return (
    <div style={{ display: 'flex', gap: 10 }}>
      <DangerBtn {...danger} />
      <SecondaryBtn {...secondary} />
      <PrimaryBtn {...primary} />
    </div>
  );
}
