'use client';

import useMobileListRedirect from '@/hooks/useMobileListRedirect';
import ProjectsListDesktop from '@/app/[locale]/projektek/desktop/ProjectsListDesktop';

export default function DemoProjectsPage() {
  if (useMobileListRedirect()) return null;
  return <ProjectsListDesktop />;
}
