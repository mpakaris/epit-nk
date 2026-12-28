'use client';

import { Page, Section, Row } from '@/components/superadmin/ui';
import { signOut } from '@/components/superadmin/ConsoleNav';

const GROUPS = [
  ['Growth', [['Business profile', 'Check a contractor on Google Maps', 'business-profile']]],
  ['Logs', [['Activity', 'Every action, by user', 'activity'], ['Emails', 'Sent and failed', 'emails']]],
  ['System', [['Health and jobs', 'Email, WhatsApp, pending deletions', 'health'], ['Tests', 'Release and monthly test runs', 'tests'], ['Email test', 'Preview and send every template', 'email-test']]],
  ['Public pages', [['Websites', 'Tradesperson pages', 'websites'], ['Client portals', 'What a client sees', 'portals'], ['Images', 'Image library', 'image-library'], ['About photo', 'Portrait on the About page', 'about']]],
  ['Product settings', [['Prices and limits', 'Plans', 'pricing'], ['AI rates', 'Cost per model', 'ai-pricing'], ['Labour rates', 'Defaults for surveys', 'labour-rates'], ['Material price database', 'Products and knowledge base', 'pricing-db']]],
];

export default function More() {
  return (
    <Page title="More">
      {GROUPS.map(([title, rows]) => (
        <Section key={title} title={title}>
          {rows.map(([name, sub, path]) => <Row key={path} title={name} sub={sub} href={`/superadmin/${path}`} right="›" />)}
        </Section>
      ))}
      <button type="button" className="sa-btn" onClick={signOut}>Sign out</button>
    </Page>
  );
}
