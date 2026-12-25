'use client';

import useMobileListRedirect from '@/hooks/useMobileListRedirect';
import SurveyListDesktop from './SurveyListDesktop';

export default function SurveyListPage() {
  if (useMobileListRedirect()) return null;
  return <SurveyListDesktop />;
}
