'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { getWebI18n } from '@/lib/websitePublicI18n';

import { useSearchParams } from 'next/navigation';
import { resolveTheme } from '@/lib/websiteThemes';
import { GLOBAL_CSS } from './styles';
import { HeroSection } from './HeroSection';
import { ContactSection } from './ContactSection';
import { AboutSection, ServicesSection, CertificationsSection, GallerySection, PricingSection, TestimonialsSection, FaqSection } from './ContentSections';
import { C } from './proShared';

const ServiceAreaMap = dynamic(() => import('@/components/ServiceAreaMap'), { ssr: false, loading: () => null });

// ---- helpers ----------------------------------------------------------------

// ---- default tokens (overridden by theme at render time) --------------------

// ---- global CSS (mobile-first) ----------------------------------------------
// T() — read a themed color, falls back to C defaults when no theme applied
function makeThemeCss(scheme, typo) {
  return `
    :root {
      --sp-hero:    ${scheme.hero};
      --sp-accent:  ${scheme.accent};
      --sp-acrgb:   ${scheme.accentRgb};
      --sp-light:   ${scheme.light};
      --sp-slate:   ${scheme.slate};
      --sp-border:  ${scheme.border};
      --sp-text:    ${scheme.text};
      --sp-muted:   ${scheme.muted};
      --sp-hfont:   ${typo.headingFont};
      --sp-bfont:   ${typo.bodyFont};
      --sp-hw:      ${typo.headingWeight};
      --sp-htrac:   ${typo.headingTracking};
      --sp-page-bg: ${scheme.darkHero ? '#060a12' : '#eef0f2'};
    }
  `;
}

// ---- hero -------------------------------------------------------------------

// ---- about ------------------------------------------------------------------

// ---- services ---------------------------------------------------------------

// ---- certifications ---------------------------------------------------------

// ---- gallery ----------------------------------------------------------------

// ---- pricing ----------------------------------------------------------------

// ---- testimonials -----------------------------------------------------------

// ---- faq --------------------------------------------------------------------

// ---- service area -----------------------------------------------------------

function ServiceAreaSection({ content, T, i18n }) {
  const { lat, lng, radius_km } = content;
  if (!lat || !lng) return null;
  return (
    <section className="sp-section" style={{ background: T?.slate || C.slate }} id="munkaterulet">
      <div className="sp-container--wide">
        <span className="sp-eyebrow">{i18n.serviceAreaEyebrow}</span>
        <h2 className="sp-h2">{i18n.serviceAreaHeading}</h2>
        <p style={{ margin: '0 0 1.5rem', color: T?.muted || C.muted, fontSize: '0.95rem', lineHeight: 1.7 }}>
          {i18n.serviceAreaRadius.replace('{radius}', radius_km)}
        </p>
        <div style={{ borderRadius: 15, overflow: 'hidden', border: `1px solid ${T?.border || C.border}` }}>
          <ServiceAreaMap lat={lat} lng={lng} radiusKm={radius_km} editable={false} height={320} />
        </div>
      </div>
    </section>
  );
}

// ---- contact ----------------------------------------------------------------

// ---- banner -----------------------------------------------------------------

function BannerSection({ content }) {
  if (!content.image_url) return null;
  return (
    <div className="sp-section" style={{ padding: 0, overflow: 'hidden' }}>
      <img
        src={content.image_url}
        alt={content.alt_text || ''}
        style={{ width: '100%', aspectRatio: '3/1', objectFit: 'cover', display: 'block' }}
        loading="lazy"
      />
    </div>
  );
}

// ---- footer -----------------------------------------------------------------

function Footer({ name, trade }) {
  return (
    <footer className="sp-section" style={{ background: '#000000', borderTop: '1px solid rgba(255,255,255,0.08)', padding: '1.5rem 1.25rem', textAlign: 'center' }}>
      <p style={{ margin: '0 0 0.3rem', fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)' }}>
        {name}{trade ? ` · ${trade}` : ''}
      </p>
      <p style={{ margin: 0, fontSize: '0.72rem', color: 'rgba(255,255,255,0.35)' }}>
        OkosSzaki.hu szakember oldal ·{' '}
        <a href="/" style={{ color: 'rgba(255,255,255,0.5)', textDecoration: 'none' }}>Légy te is szakember az OkosSzaki.hu-n</a>
      </p>
    </footer>
  );
}

// ---- section router ---------------------------------------------------------

function renderSection(section, website, aboutPhotoUrl, scheme, isPremium, i18n) {
  const c = section.content || {};
  const T = scheme;
  switch (section.section_type) {
    case 'hero':           return <HeroSection key="hero" content={c} website={website} aboutPhotoUrl={aboutPhotoUrl} T={T} i18n={i18n} />;
    case 'about':          return <AboutSection key="about" content={c} T={T} i18n={i18n} />;
    case 'services':       return <ServicesSection key="services" content={c} T={T} isPremium={isPremium} />;
    case 'certifications': return <CertificationsSection key="certifications" content={c} T={T} i18n={i18n} />;
    case 'gallery':        return <GallerySection key="gallery" content={c} T={T} />;
    case 'banner':         return <BannerSection key="banner" content={c} />;
    case 'pricing':        return <PricingSection key="pricing" content={c} T={T} />;
    case 'testimonials':   return <TestimonialsSection key="testimonials" content={c} T={T} i18n={i18n} />;
    case 'faq':            return <FaqSection key="faq" content={c} T={T} />;
    case 'service_area':   return <ServiceAreaSection key="service_area" content={c} T={T} i18n={i18n} />;
    case 'contact':        return <ContactSection key="contact" content={c} slug={website.slug} T={T} isPremium={isPremium} photoUrl={aboutPhotoUrl} i18n={i18n} />;
    default:               return null;
  }
}

// ---- page -------------------------------------------------------------------

export default function SzakemberPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = params?.slug;
  const isPreview = searchParams?.get('preview') === '1';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/pro/${slug}${isPreview ? '?preview=1' : ''}`)
      .then(async r => {
        if (r.status === 404) { setNotFound(true); return; }
        const apiData = await r.json();
        // For the demo slug, overlay any editor changes saved in localStorage
        if (slug === 'nemes-peter-felujito') {
          try {
            const raw = localStorage.getItem('okosszaki_demo_website_builder');
            if (raw) {
              const saved = JSON.parse(raw);
              if (saved.sections) {
                // Merge: keep API photo_url if localStorage section doesn't have one
                apiData.sections = saved.sections.map(lsSection => {
                  const apiSection = apiData.sections?.find(s => s.section_type === lsSection.section_type);
                  if (apiSection?.content?.photo_url && !lsSection.content?.photo_url) {
                    return { ...lsSection, content: { ...lsSection.content, photo_url: apiSection.content.photo_url } };
                  }
                  return lsSection;
                });
              }
              if (saved.theme) apiData.website = { ...apiData.website, theme: saved.theme };
            }
          } catch {}
        }
        setData(apiData);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [slug]);

  // The page arrives after its data, too late for the browser to follow a link such as #contact
  useEffect(() => {
    if (data && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [data]);

  const _pageBgForEffect = data?.website ? (resolveTheme(data.website.theme).scheme.darkHero ? '#060a12' : '#eef0f2') : null;
  useEffect(() => {
    if (!_pageBgForEffect) return;
    document.body.style.background = _pageBgForEffect;
    document.documentElement.style.background = _pageBgForEffect;
    return () => {
      document.body.style.background = '';
      document.documentElement.style.background = '';
    };
  }, [_pageBgForEffect]);

  if (loading) return (
    <div style={{ position: 'fixed', inset: 0, background: C.dark, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
      <Loader2 size={28} style={{ color: '#1e293b', animation: 'spin 1s linear infinite' }} />
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  if (notFound || !data || !data.website) return (
    <div style={{ position: 'fixed', inset: 0, background: C.dark, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 100, color: C.white }}>
      <p style={{ fontSize: '3.5rem', margin: '0 0 0.5rem', fontWeight: 900, color: '#1e293b' }}>404</p>
      <p style={{ color: '#334155', margin: '0 0 1.5rem', fontSize: '0.9rem' }}>Ez az oldal nem található</p>
      <a href="/" style={{ color: C.accent, fontSize: '0.875rem', textDecoration: 'none' }}>← Vissza a főoldalra</a>
    </div>
  );

  const { website, sections } = data;
  const i18n = getWebI18n(website.locale || 'hu');
  const { scheme, typo } = resolveTheme(website.theme);
  const isPremium = website.is_premium || false;
  const pageBg = scheme.darkHero ? '#060a12' : '#eef0f2';
  const aboutSection = sections.find(s => s.section_type === 'about');
  const aboutPhotoUrl = aboutSection?.content?.photo_url || null;
  const heroSection = sections.find(s => s.section_type === 'hero');
  const contactSection = sections.find(s => s.section_type === 'contact');
  const middleSections = sections.filter(s => s.section_type !== 'hero' && s.section_type !== 'contact' && s.section_type !== 'banner');
  const banners = (website.theme?.banners || []).filter(b => b?.image_url);
  const b1pos = banners.length >= 2 ? 2 : 1; // after 3rd section (premium) or 2nd section (free)

  return (
    <>
      {typo.fontUrl && <link rel="stylesheet" href={typo.fontUrl} />}
      <style>{makeThemeCss(scheme, typo)}{GLOBAL_CSS}</style>

      {/* Preview banner */}
      {isPreview && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, zIndex: 9999,
          background: '#0A7F72', color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '0.65rem 1rem',
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          fontSize: '0.825rem', fontWeight: 600,
          letterSpacing: '0.01em',
        }}>
          {i18n.previewBanner}
        </div>
      )}

      <div style={{ maxWidth: 1280, margin: '0 auto', overflowX: 'hidden', paddingTop: isPreview ? 44 : 0, background: pageBg }} className="sp-page">
        {heroSection && renderSection(heroSection, website, aboutPhotoUrl, scheme, isPremium, i18n)}
        {middleSections.map((s, i) => (
          <React.Fragment key={s.section_type}>
            {renderSection(s, website, aboutPhotoUrl, scheme, isPremium, i18n)}
            {i === b1pos && banners[0] && (
              <div className="sp-section" style={{ padding: 0, overflow: 'hidden' }}>
                <img src={banners[0].image_url} alt="" style={{ width: '100%', aspectRatio: '3/1', objectFit: 'cover', display: 'block' }} loading="lazy" />
              </div>
            )}
            {i === 5 && banners[1] && (
              <div className="sp-section" style={{ padding: 0, overflow: 'hidden' }}>
                <img src={banners[1].image_url} alt="" style={{ width: '100%', aspectRatio: '3/1', objectFit: 'cover', display: 'block' }} loading="lazy" />
              </div>
            )}
          </React.Fragment>
        ))}
        {contactSection && renderSection(contactSection, website, aboutPhotoUrl, scheme, isPremium, i18n)}
        <Footer name={website.owner_name} trade={website.trade?.name_hu} />
      </div>
    </>
  );
}
