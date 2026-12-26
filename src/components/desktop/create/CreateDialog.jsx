'use client';

import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import Modal from '@/components/Modal';
import UpgradePrompt from '@/components/UpgradePrompt';
import '@/styles/create-desktop.css';

/** The one look of "new pre-check / survey / offer / project": a dialog over the blurred dashboard. */
export default function CreateDialog({ type, title, onClose, onSubmit, submitLabel, busy, disabled, error, gate, children }) {
  return (
    <Modal isOpen onClose={busy ? () => {} : onClose} title={<span className={`dk-cr-title dk-cr-${type}`}>{title}</span>} maxWidth="480px">
      <form className="dk-cr" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        {children}
        {error && <span className="dk-error" role="alert">{error}</span>}
        {gate && !gate.allowed && <UpgradePrompt target={gate.upgradeTarget || 'premium'} variant="inline" />}
        {submitLabel && (
          <button type="submit" className="dk-btn dk-btn-dark dk-cr-submit" disabled={busy || disabled || (gate && !gate.allowed)}>
            {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />} {submitLabel}
          </button>
        )}
      </form>
    </Modal>
  );
}

/** Personal or one of the collectives: chips instead of a separate first step. */
export function WorkspaceChips({ collectives, value, onChange }) {
  const t = useTranslations('surveys');
  const tm = useTranslations('mobilePods');
  if (!collectives.length) return null;
  return (
    <div className="dk-cr-chips" role="group" aria-label={tm('workspaceLabel')}>
      {[{ id: null, name: t('desktop.workspacePersonal') }, ...collectives].map(c => (
        <button key={c.id || 'personal'} type="button" className="dk-cr-chip" aria-pressed={value === c.id} onClick={() => onChange(c.id)}>
          {c.name}
        </button>
      ))}
    </div>
  );
}

/** How the document is filled: blank, copy, AI… */
export function ModeTabs({ options, value, onChange, label }) {
  return (
    <div className="dk-cr-tabs" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" className="dk-cr-tab" aria-pressed={value === key} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <label className="dk-cr-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
