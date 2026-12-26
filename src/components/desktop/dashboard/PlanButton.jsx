'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { CreditCard } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { planLabel } from '@/lib/planLabel';

// The current plan, linking to the subscription page. A trial also shows when it ends.
export default function PlanButton() {
  const t = useTranslations('sidebar');
  const tc = useTranslations('common');
  const locale = useLocale();
  const { currentUser, isDemoMode } = useApp();
  if (!currentUser) return null;

  const plan = planLabel(currentUser);
  const content = (
    <>
      <CreditCard size={18} aria-hidden="true" />
      <span>
        {t(`tierLabels.${plan}`)}
        {plan === 'trial' && (
          <small style={{ display: 'block', fontSize: 12, fontWeight: 600, opacity: 0.7 }}>
            {tc('trialBannerExpires', { date: new Date(currentUser.trial_ends_at).toLocaleDateString(locale) })}
          </small>
        )}
      </span>
    </>
  );

  // The demo has no subscription to manage.
  return isDemoMode
    ? <button type="button" className="dk-account-btn" disabled>{content}</button>
    : <Link href="/elofizetes" className="dk-account-btn">{content}</Link>;
}
