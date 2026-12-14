import './globals.css';
import Script from 'next/script';
import { AppProvider } from '@/context/AppContext';
import ClarityInit from '@/components/ClarityInit';

export const metadata = {
  title: 'OkosSzaki.hu – Közösségi Koordináció',
  description: 'Közösségi projektek koordinációja, közös számla- és költségkezelése, költségmegosztás kalkulációval.',
};

const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID;
const isProd = process.env.NODE_ENV === 'production';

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
        {isProd && GTM_ID && (
          <>
            <Script
              id="gtm"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{
                __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_ID}');`,
              }}
            />
            <noscript>
              <iframe
                src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
                height="0"
                width="0"
                style={{ display: 'none', visibility: 'hidden' }}
              />
            </noscript>
          </>
        )}
        <AppProvider>
          <ClarityInit />
          {children}
        </AppProvider>
      </body>
    </html>
  );
}
