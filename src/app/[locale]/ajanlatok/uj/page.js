'use client';

import { Suspense } from 'react';
import useMobile from '@/hooks/useMobile';
import PageSpinner from '@/components/PageSpinner';
import CreateRoute from '@/components/desktop/create/CreateRoute';
import OfferNewMobile from '../mobile/OfferNewMobile';

export default function NewQuotePage() {
  const isMobile = useMobile();
  return <Suspense fallback={<PageSpinner />}>{isMobile ? <OfferNewMobile /> : <CreateRoute type="quote" />}</Suspense>;
}
