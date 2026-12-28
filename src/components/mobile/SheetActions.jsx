'use client';

import './SheetActions.css';

/**
 * The buttons of a phone sheet, always one row: an "×" to cancel and the action, 2:10.
 * The action is passed as a child and keeps its own colour and label.
 */
export default function SheetActions({ onCancel, label, children }) {
  return (
    <div className="m-sheet-actions">
      <button type="button" className="m-sheet-actions-cancel" onClick={onCancel} aria-label={label}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <div className="m-sheet-actions-main">{children}</div>
    </div>
  );
}
