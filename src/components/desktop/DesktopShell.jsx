'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import '@/styles/desktop.css';

// No sidebar: as on the phone, the logo leads home and the dashboard leads everywhere else
export default function DesktopShell({ children }) {
  const t = useTranslations('sidebar');
  const pathname = usePathname();
  const { isDemoMode } = useApp();
  const home = `${isDemoMode ? '/demo' : ''}/dashboard`;

  return (
    <div className="dk-root">
      <main className="dk-mn">
        {children}
      </main>

      {/* Sibling of dk-mn, so page content cannot scroll over it. The dashboard has its own. */}
      {!pathname.endsWith('/dashboard') && (
        <Link href={home} className="dk-home" aria-label={t('nav.dashboard')}>O</Link>
      )}
    </div>
  );
}
