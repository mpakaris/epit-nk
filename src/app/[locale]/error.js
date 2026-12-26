'use client';

import CrashScreen from '@/components/feedback/CrashScreen';
import { crashText } from '@/lib/crashText';

export default function Error({ retry }) {
  const t = crashText();
  return <CrashScreen title={t.title} body={t.body} action={t.retry} onAction={() => retry()} link={{ href: '/', label: t.home }} />;
}
