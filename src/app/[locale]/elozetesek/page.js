'use client';

import useMobileListRedirect from '@/hooks/useMobileListRedirect';
import PreCheckListDesktop from './desktop/PreCheckListDesktop';

export default function ElozetesekPage() {
  if (useMobileListRedirect()) return null;
  return <PreCheckListDesktop />;
}
