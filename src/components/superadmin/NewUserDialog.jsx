'use client';

import { LIMIT } from '@/lib/textLimits';
import { useState } from 'react';
import Modal from '@/components/Modal';
import { apiFetch } from '@/lib/apiFetch';
import { tempPassword } from '@/lib/tempPassword';

export default function NewUserDialog({ onClose, onCreated }) {
  const [form, setForm] = useState({ displayName: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    const secret = tempPassword();
    try {
      const res = await apiFetch('/api/superadmin/create-user', {
        method: 'POST', quiet: true, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, password: secret }),
      });
      if (!res.ok) return setError((await res.json()).error || 'Could not create the account.');
      setPassword(secret);
      onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="New user">
      {password ? (
        <div className="sa-form">
          <p>Account created. This temporary password is shown only once:</p>
          <code className="sa-secret">{password}</code>
          <button type="button" className="sa-btn sa-btn-primary" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form className="sa-form" onSubmit={submit}>
          <label>Name<input className="sa-input" required maxLength={LIMIT.name} value={form.displayName} onChange={set('displayName')} /></label>
          <label>Email<input className="sa-input" type="email" maxLength={LIMIT.email} required value={form.email} onChange={set('email')} /></label>
          {error && <p className="sa-error">{error}</p>}
          <button type="submit" className="sa-btn sa-btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        </form>
      )}
    </Modal>
  );
}
