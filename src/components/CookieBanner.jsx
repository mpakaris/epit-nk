'use client';

import { useState, useEffect } from 'react';
import { useLandingLocale } from '@/hooks/useLandingLocale';
import useMobile from '@/hooks/useMobile';
import { LANDING_I18N } from '@/lib/landingI18n';
import { analyticsConfigured, onConsentBannerRequest, readConsent, writeConsent } from '@/lib/consent';

const STORAGE_KEY = 'okosszaki_cookie_notice_dismissed';

const BUTTON = {
  flexShrink: 0, minHeight: 44, border: '1px solid #475569', borderRadius: 8,
  padding: '0.5rem 1.25rem', fontWeight: 700, fontSize: '0.82rem',
  cursor: 'pointer', fontFamily: 'inherit',
};

export default function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [locale] = useLandingLocale();
  const isMobile = useMobile();
  const T = (LANDING_I18N[locale] || LANDING_I18N.hu).cookie;
  // Without analytics there is nothing to consent to, only a notice
  const asks = analyticsConfigured();

  useEffect(() => {
    const answered = asks ? readConsent() : localStorage.getItem(STORAGE_KEY);
    if (!answered) setVisible(true); // eslint-disable-line react-hooks/set-state-in-effect
    return onConsentBannerRequest(() => setVisible(true));
  }, [asks]);

  const answer = (value) => {
    if (asks) writeConsent(value);
    else localStorage.setItem(STORAGE_KEY, '1');
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 10000,
      background: '#0f172a', color: '#f8fafc',
      padding: '1rem 1.25rem',
      display: 'flex', flexDirection: isMobile ? 'column' : 'row',
      alignItems: isMobile ? 'stretch' : 'center', justifyContent: 'space-between', gap: '0.75rem',
      fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif",
      fontSize: '0.82rem', lineHeight: 1.55,
      boxShadow: '0 -4px 24px rgba(0,0,0,0.25)',
    }}>
      <p style={{ margin: 0, color: '#cbd5e1', maxWidth: 680 }}>
        {asks ? T.analyticsText : T.text}{' '}
        <a
          href="/adatkezeles"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: '#93c5fd', fontWeight: 600, textDecoration: 'underline' }}
        >
          {T.link}
        </a>
      </p>
      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexShrink: 0 }}>
        {asks && (
          <button type="button" onClick={() => answer('denied')} style={{ ...BUTTON, background: 'transparent', color: '#f8fafc' }}>
            {T.decline}
          </button>
        )}
        <button type="button" onClick={() => answer('granted')} style={{ ...BUTTON, background: '#2563eb', color: '#fff' }}>
          {asks ? T.accept : T.dismiss}
        </button>
      </div>
    </div>
  );
}
