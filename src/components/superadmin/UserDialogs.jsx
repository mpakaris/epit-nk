'use client';

import { LIMIT } from '@/lib/textLimits';
import { useState } from 'react';
import Modal, { ConfirmModal, AlertModal } from '@/components/Modal';

const PLANS = ['free', 'basic', 'trial', 'premium'];

function NotifyForm({ actions, close }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  return (
    <form className="sa-form" onSubmit={async e => { e.preventDefault(); if (await actions.notify(title, body)) close(); }}>
      <label>Title<input className="sa-input" required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label>Message<textarea className="sa-input" rows={4} maxLength={1000} value={body} onChange={e => setBody(e.target.value)} /></label>
      <button type="submit" className="sa-btn sa-btn-primary" disabled={actions.busy}>Send notification</button>
    </form>
  );
}

function PlanForm({ user, actions, close }) {
  return (
    <div className="sa-form">
      {PLANS.map(tier => (
        <button key={tier} type="button" className="sa-btn" disabled={user.storedTier === tier} onClick={() => { close(); actions.setPlan(tier); }}>
          {tier[0].toUpperCase() + tier.slice(1)}{user.storedTier === tier ? ' (current)' : ''}
        </button>
      ))}
    </div>
  );
}

function TeamForm({ team, actions, close }) {
  const [tier, setTier] = useState(team.tier || 'xs');
  const [status, setStatus] = useState(team.status || 'active');
  return (
    <form className="sa-form" onSubmit={e => { e.preventDefault(); close(); actions.setTeam(team, { collective_tier: tier, status }); }}>
      <label>Size
        <select className="sa-input" value={tier} onChange={e => setTier(e.target.value)}>
          {['xs', 's', 'm', 'l'].map(t => <option key={t} value={t}>{t.toUpperCase()}</option>)}
        </select>
      </label>
      <label>Status
        <select className="sa-input" value={status} onChange={e => setStatus(e.target.value)}>
          {['active', 'not_activated', 'frozen'].map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
        </select>
      </label>
      <button type="submit" className="sa-btn sa-btn-primary" disabled={actions.busy}>Save</button>
    </form>
  );
}

function MoreForm({ user, ownedTeams, actions, close }) {
  const [typed, setTyped] = useState('');
  return (
    <div className="sa-form">
      {user.email && <a className="sa-btn" href={`mailto:${user.email}`}>Write an email</a>}
      <button type="button" className="sa-btn" onClick={() => { close(); actions.resetPassword(); }}>Reset password</button>
      <button type="button" className="sa-btn sa-btn-danger" disabled={!user.email} onClick={() => { close(); actions.remove(); }}>Delete account</button>
      <hr />
      {ownedTeams.length > 0 && <p className="sa-error">Erasing also deletes the team{ownedTeams.length > 1 ? 's' : ''} {ownedTeams.join(', ')} and its documents for every member.</p>}
      <p className="sa-muted">Erasing also removes documents this user owns inside other teams.</p>
      <label>Erase every trace (also files and logs). Type the email to confirm:
        <input className="sa-input" autoComplete="off" maxLength={LIMIT.email} value={typed} onChange={e => setTyped(e.target.value)} />
      </label>
      <button type="button" className="sa-btn sa-btn-danger" disabled={actions.busy || typed.trim() !== user.email} onClick={actions.erase}>Erase everything</button>
    </div>
  );
}

const FORMS = { notify: ['Send a notification', NotifyForm], plan: ['Change plan', PlanForm], team: ['Team', TeamForm], more: ['Account actions', MoreForm] };

/** dialog: { type, team? } | null */
export default function UserDialogs({ dialog, close, user, ownedTeams, actions }) {
  const [title, Form] = dialog ? FORMS[dialog.type] : [];
  const { confirm, notice } = actions;
  return (
    <>
      {Form && (
        <Modal isOpen onClose={close} title={dialog.team?.name || title}>
          <Form user={user} ownedTeams={ownedTeams} team={dialog.team} actions={actions} close={close} />
        </Modal>
      )}
      <ConfirmModal
        isOpen={!!confirm}
        onClose={actions.closeConfirm}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel={confirm?.confirmLabel}
        onConfirm={() => { const { run } = confirm; actions.closeConfirm(); run(); }}
      />
      <AlertModal isOpen={!!notice} onClose={actions.closeNotice} variant={notice?.variant} message={notice?.message} />
    </>
  );
}
