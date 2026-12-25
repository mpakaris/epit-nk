'use client';

import useMobileListRedirect from '@/hooks/useMobileListRedirect';
import ProjectsListDesktop from './desktop/ProjectsListDesktop';

export default function ProjectsListPage() {
  if (useMobileListRedirect()) return null;
  return <ProjectsListDesktop />;
}
