'use client';

import { useApp } from '@/context/AppContext';
import BackButton from '@/components/desktop/BackButton';
import '@/styles/desktop.css';

// No sidebar: the dashboard leads everywhere, and the back arrow leads back
export default function DesktopShell({ children }) {
  const { isDemoMode } = useApp();
  const home = `${isDemoMode ? '/demo' : ''}/dashboard`;

  return (
    <div className="dk-root">
      <main className="dk-mn">
        {children}
      </main>

      {/* Sibling of dk-mn, so page content cannot scroll over it */}
      <BackButton home={home} />
    </div>
  );
}
