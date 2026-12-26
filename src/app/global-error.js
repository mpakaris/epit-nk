'use client';

// Replaces the root layout, so it brings its own <html> and <body>.
import CrashScreen from '@/components/feedback/CrashScreen';
import { crashText } from '@/lib/crashText';

export default function GlobalError({ retry }) {
  const t = crashText();
  return (
    <html lang="hu">
      <body style={{ margin: 0 }}>
        <CrashScreen title={t.title} body={t.body} action={t.retry} onAction={() => retry()} link={{ href: '/', label: t.home }} />
      </body>
    </html>
  );
}
