'use client';

import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';
import Modal from '@/components/Modal';
import UpgradePrompt from '@/components/UpgradePrompt';
import '@/styles/create-desktop.css';

/**
 * "New pre-check / survey / offer / project" over the blurred dashboard.
 * With `doc.card` it says "Add …" and shows the project it goes into.
 */
export default function CreateDialog({ type, doc, title, onClose, onSubmit, submitLabel, busy, disabled, error, gate, children }) {
  const t = useTranslations('mobilePods');
  const card = doc?.card;
  const added = card && t('addStep', { step: t(`pipeline.step.${type}`) });

  return (
    <Modal isOpen onClose={busy ? () => {} : onClose} title={<span className={`dk-cr-title dk-cr-${type}`}>{added || title}</span>} maxWidth="480px">
      <form className="dk-cr" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        {card && <CardBanner card={card} collectiveId={doc.collectiveId} />}
        {children}
        {error && <span className="dk-error" role="alert">{error}</span>}
        {gate && !gate.allowed && <UpgradePrompt target={gate.upgradeTarget || 'premium'} variant="inline" />}
        {submitLabel && (
          <button type="submit" className="dk-btn dk-btn-dark dk-cr-submit" disabled={busy || disabled || (gate && !gate.allowed)}>
            {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />} {added || submitLabel}
          </button>
        )}
      </form>
    </Modal>
  );
}

/** Which project the document is added to, in its workspace's colour. */
function CardBanner({ card, collectiveId }) {
  const t = useTranslations('mobilePods');
  const { collectives = [], clients = [] } = useApp();
  const col = collectives.find(c => c.collective_id === collectiveId);
  const pod = col ? podColor(col.color_slot ?? col.collective_id) : PERSONAL_COLOR;
  const client = clients.find(c => c.id === card.clientId)?.name;

  return (
    <div className="dk-cr-card" style={{ '--pod': pod.bg, '--pod-fg': pod.fg }}>
      <b>{card.name}</b>
      <span>{[client, col?.name || t('personal')].filter(Boolean).join(' · ')}</span>
    </div>
  );
}

/** Personal or one of the collectives: chips instead of a separate first step. */
export function WorkspaceChips({ collectives, value, onChange }) {
  const t = useTranslations('surveys');
  const tm = useTranslations('mobilePods');
  const tt = useTranslations('transferModal');
  if (!collectives.length) return null;
  // A co-worker's document is handed to the team owner once they accept it
  const role = collectives.find(c => c.id === value)?.role;
  return (
    <>
    <div className="dk-cr-chips" role="group" aria-label={tm('workspaceLabel')}>
      {[{ id: null, name: t('desktop.workspacePersonal') }, ...collectives].map(c => (
        <button key={c.id || 'personal'} type="button" className="dk-cr-chip" aria-pressed={value === c.id} onClick={() => onChange(c.id)}>
          {c.name}
        </button>
      ))}
    </div>
    {value && role !== 'owner' && <p className="dk-cr-warn" role="note">{tt('contributorCreateWarning')}</p>}
    </>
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
