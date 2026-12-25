'use client';

import useMobileListRedirect from '@/hooks/useMobileListRedirect';

export default function ElozetesekPage() {
  if (useMobileListRedirect()) return null;
  // Desktop view: TODO — shell already applied
  return <div style={{ padding: 32, color: '#0E1116' }}>Előzetes kérdőívek — asztali nézet hamarosan</div>;
}
