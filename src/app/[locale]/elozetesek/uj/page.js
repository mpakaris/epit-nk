'use client';

import useMobileListRedirect from '@/hooks/useMobileListRedirect';
import NewPreCheckDesktop from '../desktop/NewPreCheckDesktop';

// Phones create a pre-check in the new-survey flow; this page is desktop only
export default function NewPreCheckPage() {
  if (useMobileListRedirect()) return null;
  return <NewPreCheckDesktop />;
}
