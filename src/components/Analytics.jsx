'use client';
import { useSyncExternalStore } from 'react';
import Script from 'next/script';
import { onConsentChange, readConsent } from '@/lib/consent';

const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID;

/** True only after the visitor accepted analytics. */
export function useAnalyticsConsent() {
  return useSyncExternalStore(onConsentChange, () => readConsent() === 'granted', () => false);
}

export default function Analytics() {
  const granted = useAnalyticsConsent();

  if (!granted || !GTM_ID || process.env.NODE_ENV !== 'production') return null;

  return (
    <Script id="gtm" strategy="afterInteractive">
      {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer',${JSON.stringify(GTM_ID)});`}
    </Script>
  );
}
