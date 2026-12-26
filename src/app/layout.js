import './globals.css';
import { AppProvider } from '@/context/AppContext';
import ClarityInit from '@/components/ClarityInit';
import Analytics from '@/components/Analytics';

export const metadata = {
  title: 'okosszaki. – Felmérés, árajánlat és projekt egy helyen',
  description: 'Alkalmazás szakiknak: felmérés, árajánlat, projektkövetés, költségek és ügyfélportál telefonról.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="hu">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        {/* PWA / home-screen app meta — required for proper standalone mode on iOS.
            black-translucent: status bar overlays app content (consistent with
            viewport-fit=cover and env(safe-area-inset-top) usage throughout). */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="okosszaki." />
        <meta name="theme-color" content="#EDEBE5" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&family=Orbitron:wght@700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <Analytics />
        <AppProvider>
          <ClarityInit />
          {children}
        </AppProvider>
      </body>
    </html>
  );
}
