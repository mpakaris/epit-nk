'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/apiFetch';
import { tempPassword } from '@/lib/tempPassword';
import { viewAsUser } from '@/lib/viewAsClient';

const json = (method, body) => ({ method, quiet: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Everything the console can do to one account. `confirm` and `notice` drive the dialogs. */
export default function useUserActions(user, reload) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const fail = message => setNotice({ variant: 'error', message });
  const done = message => setNotice({ variant: 'success', message });

  const call = async (url, options, message) => {
    setBusy(true);
    try {
      const res = await apiFetch(url, options);
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body.error) { fail(body.error || 'That did not work.'); return false; }
      if (message) done(message);
      reload();
      return body;
    } catch (err) {
      fail(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const ask = (title, message, confirmLabel, run) => setConfirm({ title, message, confirmLabel, run });

  return {
    busy, confirm, notice,
    closeConfirm: () => setConfirm(null),
    closeNotice: () => setNotice(null),

    viewAs: () => viewAsUser(user.id).catch(err => fail(err.message)),

    repair: ({ fix, title, detail }) => (fix === 'auth'
      ? ask(`${title}?`, detail, 'Repair sign-in', () => call('/api/superadmin/repair-auth-user', json('POST', { userId: user.id, email: user.email }), 'Sign-in repaired.'))
      : call(`/api/superadmin/users/${user.id}/repair`, json('POST', { fix }), 'Repaired.')),

    notify: (title, body) => call('/api/superadmin/send-notification',
      json('POST', { user_id: user.id, type: 'announcement', title, body }), 'Notification sent.'),

    setPlan: (tier) => ask('Change the plan?', `${user.name} will be set to "${tier}". A paid Creem subscription is canceled at once${tier === 'basic' ? ' (a paid Basic one stays)' : ''}.`, 'Change plan',
      () => call('/api/superadmin/subscriptions', json('PATCH', { userId: user.id, tier }), 'Plan changed.')),

    setTeam: (team, change) => ask('Change the team?', `${team.name}: size ${change.collective_tier.toUpperCase()}, ${change.status.replace('_', ' ')}. This affects every member. Billing in Creem is not changed.`, 'Change team',
      () => call('/api/superadmin/subscriptions', json('PATCH', { collectiveId: team.id, ...change }), 'Team updated.')),

    resetPassword: () => ask('Set a temporary password?', 'The current password stops working.', 'Reset password', async () => {
      const password = tempPassword();
      if (await call('/api/superadmin/reset-password', json('POST', { userId: user.id, temporaryPassword: password }))) {
        setNotice({ variant: 'success', message: `Temporary password, shown only once: ${password}` });
      }
    }),

    remove: () => ask('Delete this account?', `${user.email}: paid subscriptions are canceled, personal documents deleted, the profile anonymised and sign-in blocked. This cannot be undone.`, 'Delete account', async () => {
      if (await call('/api/superadmin/execute-deletions', json('POST', { userId: user.id, email: user.email }))) router.push('/superadmin/users');
    }),

    erase: async () => {
      const body = await call('/api/superadmin/total-recall', json('DELETE', { userId: user.id, email: user.email }));
      if (!body) return;
      if (body.warnings) setNotice({ variant: 'error', message: `Erased, but some parts failed: ${body.warnings.join('; ')}` });
      else router.push('/superadmin/users');
    },
  };
}
