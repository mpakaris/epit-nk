'use client';

import useMobile from '@/hooks/useMobile';
import CreateRoute from '@/components/desktop/create/CreateRoute';
import NewSurveyMobile from '../mobile/NewSurveyMobile';

export default function NewSurveyPage() {
  const isMobile = useMobile();
  return isMobile ? <NewSurveyMobile /> : <CreateRoute type="survey" />;
}
