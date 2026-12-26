'use client';

import { usePathname } from 'next/navigation';
import { AppProvider } from '@/context/AppContext';
import ClarityInit from '@/components/ClarityInit';

// The superadmin console is a separate app: the product's state is never loaded there.
export default function Providers({ children }) {
  if (usePathname().startsWith('/superadmin')) return children;
  return (
    <AppProvider>
      <ClarityInit />
      {children}
    </AppProvider>
  );
}
