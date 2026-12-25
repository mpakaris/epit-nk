'use client';

import useMobileListRedirect from '@/hooks/useMobileListRedirect';
import OfferListDesktop from './OfferListDesktop';

export default function QuotesListPage() {
  if (useMobileListRedirect()) return null;
  return <OfferListDesktop />;
}
