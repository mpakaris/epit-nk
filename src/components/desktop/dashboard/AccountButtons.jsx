'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { LogOut, UserRound } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import PlanButton from './PlanButton';

// Bottom of the workspace column. The demo has no account, so both are switched off there.
export default function AccountButtons() {
  const t = useTranslations('mobilePods');
  const { logout } = useApp();
  const account = (
    <>
      <UserRound size={18} aria-hidden="true" /> {t('myAccount')}
    </>
  );

  return (
    <div className="dk-account">
      <PlanButton />
      {<Link href="/profil" className="dk-account-btn">{account}</Link>}
      <button type="button" className="dk-account-btn" onClick={logout}>
        <LogOut size={18} aria-hidden="true" /> {t('logout')}
      </button>
    </div>
  );
}
