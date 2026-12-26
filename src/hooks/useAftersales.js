'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { apiFetch } from '@/lib/apiFetch';

const LINK_KEY = 'okosszaki_google_review_url';

// The send form behind "after the work" on mobile and desktop
export default function useAftersales(client) {
  const t = useTranslations('aftersales');
  const appLocale = useLocale();
  const { isDemoMode, impersonating } = useApp();
  const { allowed, upgradeTarget } = useFeatureGate('aftersales', { inCollective: false });
  const [fields, setFields] = useState(() => ({
    kind: 'review', locale: appLocale, percent: '10', days: '7', message: '',
    // The Google link is the same for every client: remembered on this device. The form only mounts in the browser.
    googleUrl: (typeof window !== 'undefined' && localStorage.getItem(LINK_KEY)) || '',
  }));
  const [reviews, setReviews] = useState([]);
  const [sending, setSending] = useState(false);
  const [alert, setAlert] = useState({ open: false, message: '', type: 'error' });
  const unavailable = isDemoMode || !!impersonating;

  const set = (key, value) => setFields(f => ({ ...f, [key]: value }));
  const fail = (message) => setAlert({ open: true, message: message || t('failed'), type: 'error' });

  useEffect(() => {
    if (unavailable || !client?.id) return;
    apiFetch(`/api/aftersales?client_id=${client.id}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => d && setReviews(d.reviews))
      .catch(() => {});
  }, [client?.id, unavailable]);

  const send = async () => {
    setSending(true);
    try {
      const res = await apiFetch('/api/aftersales', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, clientId: client.id, percent: Number(fields.percent), days: Number(fields.days) }),
      }).catch(() => null);
      setSending(false);
      if (!res?.ok) return fail((await res?.json().catch(() => null))?.error);
      if (fields.kind === 'review') localStorage.setItem(LINK_KEY, fields.googleUrl.trim());
      setAlert({ open: true, message: t('sent', { email: client.email }), type: 'success' });
    } finally {
      setSending(false);
    }
  };

  const decide = async (review, status) => {
    const res = await apiFetch(`/api/aftersales/reviews/${review.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
    }).catch(() => null);
    if (!res?.ok) return fail((await res?.json().catch(() => null))?.error);
    setReviews(list => list.map(r => (r.id === review.id ? { ...r, status } : r)));
  };

  // Why nothing can be sent, or null
  const blocked = unavailable ? t('unavailable')
    : !client ? t('noClient')
    : !client.email ? t('noEmail')
    : !allowed ? t('upgrade', { plan: upgradeTarget === 'premium' ? 'Premium' : 'Basic' })
    : null;

  return { fields, set, send, sending, blocked, reviews, decide, alert, clearAlert: () => setAlert(a => ({ ...a, open: false })) };
}
