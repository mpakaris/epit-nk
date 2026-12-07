'use client';

import useMobile from '@/hooks/useMobile';
import ElozetesekMobile from './ElozetesekMobile';

export default function ElozetesekPage() {
  const isMobile = useMobile();
  // Desktop view: TODO — shell already applied
  if (!isMobile) return <div style={{ padding: 32, color: '#0E1116' }}>Előzetes kérdőívek — asztali nézet hamarosan</div>;
  return <ElozetesekMobile />;
}
