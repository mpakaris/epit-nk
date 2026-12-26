import { redirect } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { currentCaller } from '@/lib/superadminGuard';
import FeedbackProvider from '@/components/feedback/FeedbackProvider';
import ConsoleNav from '@/components/superadmin/ConsoleNav';
import messages from '../../../messages/en.json';
import './console.css';

export const metadata = { title: 'okosszaki. – Administration', robots: { index: false, follow: false } };

// The console is its own app: no product shell, no AppContext. English only.
// The messages are here for the shared dialog components.
export default async function ConsoleLayout({ children }) {
  const caller = await currentCaller();
  if (!caller) redirect('/login');
  if (caller.role !== 'superadmin') redirect('/dashboard');

  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <FeedbackProvider>
        <div className="sa">
          <ConsoleNav />
          <main className="sa-main">{children}</main>
        </div>
      </FeedbackProvider>
    </NextIntlClientProvider>
  );
}
