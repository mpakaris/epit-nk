'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import AuthModal from '@/components/AuthModal';
import CookieBanner from '@/components/CookieBanner';
import AuthErrorNotice from '@/components/AuthErrorNotice';
import LandingRedesign from '@/components/landing/LandingRedesign';
import { useLandingLocale } from '@/hooks/useLandingLocale';
import { LANDING_I18N } from '@/lib/landingI18n';
import { isViewing } from '@/lib/viewAsClient';

export default function HomePage() {
  const router = useRouter();
  const { currentUser, loading } = useApp();
  const [locale, setLocale] = useLandingLocale();
  const [show, setShow] = useState(false);
  const [authView, setAuthView] = useState(null);

  useEffect(() => { document.title = (LANDING_I18N[locale] || LANDING_I18N.hu).metaTitle; }, [locale]);

  useEffect(() => {
    if (!loading) {
      if (currentUser) {
        if (currentUser.must_change_password && !isViewing()) router.replace('/change-password');
        else if (currentUser.role === 'superadmin') router.replace('/superadmin');
        else router.replace('/dashboard');
      } else {
        setShow(true);
      }
    }
  }, [currentUser, loading, router]);

  if (!show) return null;

  return (
    <>
      <LandingRedesign locale={locale} onLocale={setLocale} onAuth={setAuthView} />
      {authView && <AuthModal onClose={() => setAuthView(null)} initialView={authView} />}
      <CookieBanner />
      <AuthErrorNotice locale={locale} />
    </>
  );
}
