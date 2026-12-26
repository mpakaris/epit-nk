'use client';
import { useEffect, useRef } from 'react';
import Clarity from '@microsoft/clarity';
import { useApp } from '@/context/AppContext';
import { useAnalyticsConsent } from '@/components/Analytics';

const PROJECT_ID = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;
const EXCLUDED = (process.env.NEXT_PUBLIC_CLARITY_EXCLUDED_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

export default function ClarityInit() {
  const { currentUser } = useApp();
  const initialized = useRef(false);
  const granted = useAnalyticsConsent();

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!granted || !PROJECT_ID || initialized.current) return;
    initialized.current = true;
    Clarity.init(PROJECT_ID);
  }, [granted]);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!currentUser?.email) return;
    if (EXCLUDED.includes(currentUser.email.toLowerCase())) {
      window.clarity?.('stop');
    }
  }, [currentUser?.email, granted]);

  return null;
}
