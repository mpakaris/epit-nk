'use client';

import { Suspense } from 'react';
import useMobile from '@/hooks/useMobile';
import PageSpinner from '@/components/PageSpinner';
import CreateRoute from '@/components/desktop/create/CreateRoute';
import ProjectNewMobile from '../mobile/ProjectNewMobile';

export default function NewProjectPage() {
  const isMobile = useMobile();
  return <Suspense fallback={<PageSpinner />}>{isMobile ? <ProjectNewMobile /> : <CreateRoute type="project" />}</Suspense>;
}
