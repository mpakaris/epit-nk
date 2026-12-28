'use client';

import { useEffect, useState } from 'react';
import { AlertModal } from '@/components/Modal';
import { AUTH_I18N } from '@/lib/landingI18n';

// A refused Google sign-in comes back to the landing page with ?auth_error=
export default function AuthErrorNotice({ locale }) {
  const [blocked, setBlocked] = useState(false);
  const T = AUTH_I18N[locale] || AUTH_I18N.hu;

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('auth_error') !== 'user_banned') return;
    setBlocked(true);
    url.searchParams.delete('auth_error');
    window.history.replaceState({}, '', url.toString());
  }, []);

  return <AlertModal isOpen={blocked} onClose={() => setBlocked(false)} title={T.blockedTitle} message={T.blockedMessage} />;
}
