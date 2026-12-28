'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchJson } from '@/lib/api';
import { teamCancelWarning } from '@/lib/teamCancelWarning';

/**
 * The user's Basic subscription with cancel and resume. Creem's live status wins over
 * ours, so a change made in the billing portal shows too. Errors are shown by apiFetch.
 */
export function useBasicSubscription(enabled, reloadKey, onChanged, t) {
  const [sub, setSub] = useState(null); // { id, isCancelled, activeUntil, renewsAt }
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState(null); // a team that is still being billed

  const refresh = useCallback(async () => {
    const { basicSub } = await fetchJson('/api/auth/profile');
    if (!basicSub) return setSub(null);
    const id = basicSub.creem_subscription_id;
    const cancelled = basicSub.status === 'scheduled_cancel';
    const next = { id, isCancelled: cancelled, activeUntil: cancelled ? basicSub.period_end : null, renewsAt: cancelled ? null : basicSub.period_end };
    setSub(next);
    const live = await fetchJson('/api/subscriptions/status', { method: 'POST', body: { subscriptionId: id } });
    if (live.status === 'scheduled_cancel') setSub({ id, isCancelled: true, activeUntil: live.current_period_end || next.activeUntil, renewsAt: null });
    else if (live.status === 'active') setSub({ id, isCancelled: false, activeUntil: null, renewsAt: live.next_billing_date || live.current_period_end });
  }, []);

  useEffect(() => {
    if (enabled) refresh().catch(() => {}); // eslint-disable-line react-hooks/set-state-in-effect
  }, [enabled, reloadKey, refresh]);

  const change = useCallback(async (action) => {
    if (!sub) return;
    setBusy(true);
    try {
      const data = await fetchJson(`/api/subscriptions/${action}`, { method: 'POST', body: { subscriptionId: sub.id } });
      setWarning(teamCancelWarning(data, t));
      await refresh();
      onChanged?.();
    } catch {
      // the standard error dialog is already open
    } finally {
      setBusy(false);
    }
  }, [sub, refresh, onChanged, t]);

  return {
    sub: enabled ? sub : null,
    busy,
    warning,
    clearWarning: () => setWarning(null),
    cancel: () => change('cancel'),
    resume: () => change('resume'),
  };
}
