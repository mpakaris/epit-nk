'use client';

import { usePathname } from 'next/navigation';
import LoadingGate from '@/components/LoadingGate';
import DesktopShell from '@/components/desktop/DesktopShell';
import MobileDocument from '@/components/mobile/MobileDocument';
import FeedbackProvider from '@/components/feedback/FeedbackProvider';

// Landing page routes — no shell wrapper so position:fixed elements reach the viewport.
// Safari clips position:fixed inside overflow:hidden ancestors (known bug),
// and dk-mn has overflow:hidden, so the landing page must render outside the shell.
const SHELL_SKIP = ['/', '/hu', '/de', '/en'];

export default function AppShell({ children, isMobile }) {
  return <FeedbackProvider><Shell isMobile={isMobile}>{children}</Shell></FeedbackProvider>;
}

function Shell({ children, isMobile }) {
  const pathname = usePathname();

  if (SHELL_SKIP.includes(pathname)) {
    return <LoadingGate>{children}</LoadingGate>;
  }

  return (
    <LoadingGate>
      {isMobile ? (
        <div className="m-root" style={{ minHeight: '100dvh', background: 'var(--m-canvas)' }}>
          <MobileDocument />
          {children}
        </div>
      ) : (
        <DesktopShell>
          {children}
        </DesktopShell>
      )}
    </LoadingGate>
  );
}
