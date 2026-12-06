import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { detectMobile } from '@/lib/detectMobile';
import AppShell from '@/components/AppShell';

export default async function LocaleLayout({ children, params }) {
  const { locale } = await params;
  const [messages, isMobile] = await Promise.all([
    getMessages({ locale }),
    detectMobile(),
  ]);

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <AppShell isMobile={isMobile}>
        {children}
      </AppShell>
    </NextIntlClientProvider>
  );
}
