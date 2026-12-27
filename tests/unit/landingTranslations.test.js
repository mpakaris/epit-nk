import { describe, it, expect } from 'vitest';
import hu from '@/lib/landing/hu';
import de from '@/lib/landing/de';
import { createLocalizer } from '@/lib/landing/localize';
import { landingHtml } from '@/components/landing/markup';

const textsOf = (html) => html.split(/<[^>]*>/).filter((s) => s.trim());

describe('landing page translations', () => {
  it('has the same keys in Hungarian and German', () => {
    expect(Object.keys(hu.words).sort()).toEqual(Object.keys(de.words).sort());
  });

  it.each(['hu', 'de'])('translates every text in the markup (%s)', (locale) => {
    const i18n = createLocalizer(locale);
    textsOf(landingHtml({ locale, cookieLabel: null })).forEach((text) => i18n.t(text));
    expect([...i18n.missing]).toEqual([]);
  });
});
