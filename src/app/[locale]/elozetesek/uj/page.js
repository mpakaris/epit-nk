'use client';

import useMobileListRedirect from '@/hooks/useMobileListRedirect';
import CreateRoute from '@/components/desktop/create/CreateRoute';

// Phones create a pre-check in the new-survey flow; this page is desktop only
export default function NewPreCheckPage() {
  if (useMobileListRedirect()) return null;
  return <CreateRoute type="precheck" />;
}
