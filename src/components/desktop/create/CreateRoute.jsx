'use client';

import { Suspense } from 'react';
import { useApp } from '@/context/AppContext';
import PageSpinner from '@/components/PageSpinner';
import DashboardDesktop from '@/app/[locale]/dashboard/desktop/DashboardDesktop';
import CreateForm from './CreateForm';

// The desktop ".../uj" routes: the dashboard stays behind, the form opens over it
export default function CreateRoute({ type }) {
  const { currentUser, loading, dataReady } = useApp();
  if (loading || !dataReady || !currentUser) return <PageSpinner />;
  return (
    <Suspense fallback={<PageSpinner />}>
      <DashboardDesktop currentUser={currentUser} />
      <CreateForm type={type} />
    </Suspense>
  );
}
