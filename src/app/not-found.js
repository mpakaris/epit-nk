'use client';

import CrashScreen from '@/components/feedback/CrashScreen';
import { crashText } from '@/lib/crashText';

export default function NotFound() {
  const t = crashText();
  return <CrashScreen title={t.missing} link={{ href: '/', label: t.home }} />;
}
