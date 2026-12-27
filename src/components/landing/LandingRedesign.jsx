'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { analyticsConfigured, openConsentBanner } from '@/lib/consent';
import { LANDING_I18N } from '@/lib/landingI18n';
import { createLocalizer } from '@/lib/landing/localize';
import { landingHtml } from './markup';
import { startLanding } from './engine';
import './styles/part1.css';
import './styles/part2.css';
import './styles/part3.css';
import './styles/reviews.css';
import './styles/page.css';

/**
 * The public landing page. Its markup and animations are written against the DOM
 * (ported from design/landing/redesign), so React only owns the outer element.
 * The markup is our own static text: no user content goes into it.
 */
export default function LandingRedesign({ locale, onLocale, onAuth }) {
  const ref = useRef(null);
  const handlers = useRef({ onLocale, onAuth });
  useEffect(() => { handlers.current = { onLocale, onAuth }; });

  useLayoutEffect(() => {
    const root = ref.current;
    const scrolled = window.scrollY;
    const i18n = createLocalizer(locale);
    const cookieLabel = analyticsConfigured() ? (LANDING_I18N[locale] || LANDING_I18N.hu).cookie.settings : null;
    root.innerHTML = landingHtml({ locale, cookieLabel });
    i18n.localize(root);
    const stop = startLanding(root, i18n);
    window.scrollTo({ top: scrolled, behavior: 'instant' });
    // the old markup stays until the next run replaces it: emptying it would jump to the top
    return stop;
  }, [locale]);

  const onClick = (e) => {
    const hit = (selector) => e.target.closest(selector);
    const demo = hit('[data-demo]');
    if (demo) { handlers.current.onAuth(demo.dataset.demo === 'login' ? 'login' : 'register'); return; }
    const lang = hit('[data-lang]');
    if (lang) { handlers.current.onLocale(lang.dataset.lang); return; }
    if (hit('[data-cookies]')) { openConsentBanner(); return; }
    const anchor = hit('a[href^="#"]');
    if (anchor) {
      e.preventDefault();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      ref.current.querySelector(anchor.getAttribute('href'))?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    }
  };

  return <div ref={ref} className="okl" lang={locale} onClick={onClick} />;
}
