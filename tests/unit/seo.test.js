import { describe, it, expect } from 'vitest';
import { websiteMetadata, websiteJsonLd, jsonLdText } from '@/lib/seo';
import { localizeHtml } from '@/lib/landing/localize';
import { landingHtml } from '@/components/landing/markup';

const data = (premium = true) => ({
  website: { slug: 'kocs-nandor', owner_name: 'Kócs Nándor', trade: { name_hu: 'Vízszerelő' }, city: 'Szőlősgyörök', is_premium: premium },
  sections: [{ section_type: 'contact', content: { phone: '+36 30 1' } }],
});

describe('search engine data', () => {
  it('names the person, trade and town', () => {
    expect(websiteMetadata(data()).title).toBe('Kócs Nándor – vízszerelő, Szőlősgyörök');
    expect(websiteMetadata(data()).alternates.canonical).toBe('https://www.okosszaki.hu/pro/kocs-nandor');
  });
  it('gives the phone number only where the page shows it', () => {
    expect(websiteJsonLd(data()).telephone).toBe('+36 30 1');
    expect(websiteJsonLd(data(false)).telephone).toBeUndefined();
  });
  it('lets no text close the script tag', () => {
    expect(jsonLdText({ name: '</script><img>' })).not.toContain('<');
  });
  it('translates the landing text without a document', () => {
    const html = localizeHtml(landingHtml({ locale: 'hu', cookieLabel: null }), 'hu');
    expect(html).toContain('Jó munkához jó szerszám kell.');
  });
});
