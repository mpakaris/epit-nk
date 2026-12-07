'use client';

import useMobile from '@/hooks/useMobile';
import PreCheckDetailMobile from './PreCheckDetailMobile';

export default function PreCheckDetailPage() {
  const isMobile = useMobile();
  if (!isMobile) return <div style={{ padding: 32 }}>Asztali nézet hamarosan</div>;
  return <PreCheckDetailMobile />;
}
