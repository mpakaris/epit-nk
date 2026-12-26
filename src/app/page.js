'use client';

import { isViewing } from '@/lib/viewAsClient';
import { PRICE_EUR, formatEur, approxHuf } from '@/lib/prices';
import { analyticsConfigured, openConsentBanner } from '@/lib/consent';
import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import AuthModal from '@/components/AuthModal';
import CookieBanner from '@/components/CookieBanner';
import { useLandingLocale } from '@/hooks/useLandingLocale';
import { LANDING_I18N } from '@/lib/landingI18n';
import Image from 'next/image';
import { Check, ArrowRight, Hammer, ChevronDown, Menu, X, FolderKanban, ClipboardList, MessageSquare } from 'lucide-react';
import TestimonialsCarousel from '@/components/TestimonialsCarousel';
import QuoteDetailPreview from '@/components/preview/QuoteDetailPreview';
import { CSS } from './landingCss';

const STEP_MEDIA = [
  { bg: 'linear-gradient(160deg,#fef9f0 0%,#fde8b8 100%)', Icon: ClipboardList, iconColor: '#d97706' },
  { preview: QuoteDetailPreview, previewKey: 'offer' },
  { bg: 'linear-gradient(160deg,#f0f2f6 0%,#d0d7e4 100%)', Icon: FolderKanban, iconColor: '#3d4f6a' },
  { bg: 'linear-gradient(160deg,#fdf2f5 0%,#f5c6d4 100%)', Icon: MessageSquare, iconColor: '#B8456B' },
];

export default function HomePage() {
  const router = useRouter();
  const { currentUser, loading } = useApp();
  const [locale, setLocale] = useLandingLocale();
  const T = LANDING_I18N[locale] || LANDING_I18N.hu;

  useEffect(() => { document.title = T.metaTitle; }, [T]);

  const [show, setShow]               = useState(false);
  const [authOpen, setAuthOpen]       = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq]         = useState(null);
  const [navProgress, setNavProgress] = useState(0);
  const authViewRef = useRef('login');
  const heroRef = useRef(null);

  const openLogin    = () => { authViewRef.current = 'login';    setAuthOpen(true); };
  const openRegister = () => { authViewRef.current = 'register'; setAuthOpen(true); };

  const [dragY, setDragY]       = useState(0);
  const dragStartRef            = useRef(null);
  const isDraggingRef           = useRef(false);

  useEffect(() => {
    if (!loading) {
      if (currentUser) {
        if (currentUser.must_change_password && !isViewing()) router.replace('/change-password');
        else if (currentUser.role === 'superadmin') router.replace('/superadmin');
        else router.replace('/dashboard');
      } else {
        setShow(true);
      }
    }
  }, [currentUser, loading, router]);

  useEffect(() => {
    if (!show) return;
    const root = document.querySelector('.lp-root');
    if (!root) return;
    const onScroll = () => {
      const heroHeight = heroRef.current?.offsetHeight ?? 600;
      setNavProgress(Math.min(1, root.scrollTop / heroHeight));
    };
    onScroll();
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => root.removeEventListener('scroll', onScroll);
  }, [show]);

  if (!show) return null;

  const onSheetPointerDown = (e) => {
    dragStartRef.current = { y: e.clientY, time: Date.now() };
    isDraggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onSheetPointerMove = (e) => {
    if (!isDraggingRef.current || !dragStartRef.current) return;
    const dy = e.clientY - dragStartRef.current.y;
    if (dy > 0) setDragY(dy);
  };
  const onSheetPointerUp = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    const dy = dragY;
    const elapsed = Date.now() - (dragStartRef.current?.time ?? Date.now());
    const velocity = dy / Math.max(elapsed, 1);
    dragStartRef.current = null;
    setDragY(0);
    if (dy > 100 || velocity > 0.5) setMobileMenuOpen(false);
  };

  return (
    <>
      <style>{CSS}</style>
      <div className="lp-root">

        {/* ── NAVBAR ── */}
        <header className={`lp-nav${navProgress > 0.6 ? ' solid' : ''}`}
          style={{
            background: `rgba(255,255,255,${navProgress})`,
            boxShadow: navProgress > 0.05
              ? `0 0 0 1px rgba(15,18,24,${0.06 * navProgress}), 0 12px 30px -18px rgba(15,18,24,${0.35 * navProgress})`
              : 'none',
          }}>
          <div className="lp-nav-in">
            <a href="/" className="lp-logo">
              okosszaki<span className="lp-logo-dot">.</span>
            </a>

            <nav className="lp-nav-links lp-hide-mobile">
              <a href="#features" className="lp-nav-link">{T.nav.features}</a>
              <a href="#pricing"  className="lp-nav-link">{T.nav.pricing}</a>
              <a href="#faq"      className="lp-nav-link">{T.nav.faq}</a>
              <a href="/about" target="_blank" rel="noopener noreferrer" className="lp-nav-link">{T.nav.about}</a>
            </nav>

            <div className="lp-nav-right lp-hide-mobile">
              <div className="lp-lang">
                {['hu','de','en'].map(loc => {
                  const active = locale === loc;
                  const solid = navProgress > 0.6;
                  const bg = active ? (solid ? '#fff' : 'rgba(255,255,255,0.18)') : 'transparent';
                  const color = active ? (solid ? '#0c0e12' : '#fff') : (solid ? '#5f6671' : 'rgba(255,255,255,0.6)');
                  return (
                    <button key={loc} type="button" className="lp-lang-btn"
                      style={{ background: bg, color, boxShadow: active && solid ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}
                      onClick={() => setLocale(loc)}>
                      {loc}
                    </button>
                  );
                })}
              </div>
              <button onClick={openLogin} className="lp-nav-login">{T.nav.login}</button>
              <button onClick={openRegister} className="lp-btn lp-btn-sm lp-nav-cta">
                {T.nav.register}
              </button>
            </div>

            <button onClick={() => setMobileMenuOpen(true)} className="lp-show-mobile"
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 8, borderRadius: 8, color: navProgress > 0.6 ? '#0c0e12' : '#fbf5ea', display: 'flex' }}
              aria-label="Menü">
              <Menu size={22} />
            </button>
          </div>
        </header>

        {/* ── HERO ── */}
        <section className="lp-hero-card" ref={heroRef}>
          <div style={{ position: 'absolute', inset: 0, zIndex: 0, overflow: 'hidden' }}>
            <Image src="/api/hero-image" alt="" fill priority unoptimized
              style={{ objectFit: 'cover', objectPosition: 'center 40%' }} />
          </div>
          <div className="lp-hero-ov" aria-hidden="true" />
          <div className="lp-hero-inner">
            <h1 className="lp-hero-h" style={{ whiteSpace: 'pre-line' }}>{T.kaki.headline}</h1>
            <p style={{ color: 'rgba(251,245,234,0.75)', fontSize: 'clamp(18px,2vw,22px)', lineHeight: 1.5, margin: '0 0 6px', textShadow: '0 1px 16px rgba(12,14,18,0.5)' }}>{T.kaki.line1}</p>
            <p style={{ color: 'var(--cream)', fontSize: 'clamp(18px,2vw,22px)', fontWeight: 700, lineHeight: 1.5, margin: '0 0 36px', textShadow: '0 1px 16px rgba(12,14,18,0.5)' }}>{T.kaki.line2}</p>
            <button onClick={openRegister} className="lp-btn lp-btn-light lp-btn-pill">
              {T.hero.cta1}
              <span className="lp-arr"><ArrowRight size={18} /></span>
            </button>
            <ul className="lp-hero-trust" style={{ marginTop: 24 }}>
              <li>{T.hero.trust1}</li>
              <li><span className="lp-ht-dot" aria-hidden="true">·</span>{T.hero.trust2}</li>
              <li><span className="lp-ht-dot" aria-hidden="true">·</span>{T.hero.trust3}</li>
            </ul>
          </div>
        </section>

        {/* ── CATCHPHRASE ── */}
        <section className="lp-sec">
          <div className="lp-wrap" style={{ maxWidth: 680, textAlign: 'center' }}>
            <h2 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontWeight: 800, fontSize: 'clamp(32px,4vw,56px)', letterSpacing: '-0.025em', lineHeight: 1.0, color: 'var(--ink)', margin: '0 0 20px' }}>
              <span style={{ display: 'block', fontSize: '0.65em', marginBottom: '0.1em' }}>
                <del style={{ background: 'linear-gradient(var(--gold),var(--gold)) no-repeat 0 55% / 100% max(2px,.065em)', textDecoration: 'none', opacity: 0.45, padding: '0 0.06em' }}>{T.hero.headlineStrike}</del>
              </span>
              {T.hero.headlineFix}
            </h2>
            <p style={{ fontSize: 'clamp(16px,1.6vw,18px)', color: 'var(--body)', lineHeight: 1.6, margin: '0 auto', maxWidth: 480, whiteSpace: 'pre-line' }}>{T.hero.subtitle}</p>
          </div>
        </section>

        {/* ── STEPS ── */}
        <section id="features" className="lp-sec" style={{ paddingTop: 0 }}>
          <div className="lp-wrap">
            <div className="lp-alt">
              {T.steps.items.map((item, i) => (
                <div key={i} className={`lp-alt-row${i % 2 === 1 ? ' lp-alt-flip' : ''}`}>
                  <div className="lp-alt-media" style={{ background: STEP_MEDIA[i]?.preview ? 'transparent' : (STEP_MEDIA[i]?.bg || '#f1f3f6') }}>
                    {STEP_MEDIA[i]?.preview
                      ? React.createElement(STEP_MEDIA[i].preview, { data: T.preview[STEP_MEDIA[i].previewKey] })
                      : (
                        <div className="lp-step-icon-wrap">
                          {STEP_MEDIA[i] && React.createElement(STEP_MEDIA[i].Icon, { size: 36, color: STEP_MEDIA[i].iconColor })}
                        </div>
                      )
                    }
                  </div>
                  <div className="lp-alt-text">
                    <span className="lp-alt-pill">{item.step}</span>
                    {item.pain && <p className="lp-alt-pain">{item.pain}</p>}
                    <h3 className="lp-alt-h3">{item.title}</h3>
                    <p className="lp-alt-p">{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── TESTIMONIALS ── */}
        <div className="lp-sec">
          <TestimonialsCarousel locale={locale} />
        </div>

        {/* ── PRICING ── */}
        <section id="pricing" className="lp-sec lp-sec-last">
          <div className="lp-wrap">
            <div className="lp-sec-head" style={{ marginBottom: 52 }}>
              <h2 className="lp-h2" style={{ marginBottom: 10 }}>{T.pricing.headline}</h2>
              <p className="lp-lead">{T.pricing.subtitle}</p>
            </div>
            <div className="lp-pricing-grid">
              {/* Free */}
              <div className="lp-price-card">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <h3 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontWeight: 800, fontSize: '1.05rem', color: '#0c0e12', margin: 0, letterSpacing: '-0.02em' }}>{T.pricing.freeName}</h3>
                    <span style={{ fontSize: 11, fontWeight: 700, background: '#f1f3f6', color: '#5f6671', padding: '3px 10px', borderRadius: 999 }}>{T.pricing.freeTag}</span>
                  </div>
                  <p style={{ fontSize: 13, color: '#5f6671', margin: '0 0 20px' }}>{T.pricing.freeDesc}</p>
                  <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#0c0e12', letterSpacing: '-0.04em', fontFamily: "'Bricolage Grotesque',sans-serif", marginBottom: 20 }}>
                    {T.pricing.freePrice} <span style={{ fontSize: 14, fontWeight: 500, color: '#7a818c' }}>{T.pricing.perMonth}</span>
                  </div>
                  <ul className="lp-price-items">
                    {T.pricing.freeItems.map(f => (
                      <li key={f} className="lp-price-item"><Check size={14} color="#0A7F72" style={{ flexShrink: 0, marginTop: 1 }} />{f}</li>
                    ))}
                  </ul>
                </div>
                <button onClick={openRegister} className="lp-btn lp-btn-outline lp-btn-sm" style={{ width: '100%' }}>{T.pricing.freeBtn}</button>
              </div>

              {/* Basic */}
              <div className="lp-price-card">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <h3 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontWeight: 800, fontSize: '1.05rem', color: '#0c0e12', margin: 0, letterSpacing: '-0.02em' }}>{T.pricing.basicName}</h3>
                    <span style={{ fontSize: 11, fontWeight: 700, background: '#f1f3f6', color: '#5f6671', padding: '3px 10px', borderRadius: 999 }}>{T.pricing.basicTag}</span>
                  </div>
                  <p style={{ fontSize: 13, color: '#5f6671', margin: '0 0 20px' }}>{T.pricing.basicDesc}</p>
                  <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#0c0e12', letterSpacing: '-0.04em', fontFamily: "'Bricolage Grotesque',sans-serif", marginBottom: 20 }}>
                    {formatEur(PRICE_EUR.basic, locale)} <span style={{ fontSize: 14, fontWeight: 500, color: '#7a818c' }}>{T.pricing.perMonth} · {approxHuf(PRICE_EUR.basic)}</span>
                  </div>
                  <ul className="lp-price-items">
                    {T.pricing.basicItems.map(f => (
                      <li key={f} className="lp-price-item"><Check size={14} color="#0A7F72" style={{ flexShrink: 0, marginTop: 1 }} />{f}</li>
                    ))}
                  </ul>
                </div>
                <button onClick={openRegister} className="lp-btn lp-btn-outline lp-btn-sm" style={{ width: '100%' }}>{T.pricing.basicBtn}</button>
              </div>

              {/* Premium */}
              <div className="lp-price-card featured">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <h3 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontWeight: 800, fontSize: '1.05rem', color: '#0c0e12', margin: 0, letterSpacing: '-0.02em' }}>{T.pricing.premiumName}</h3>
                    <span style={{ fontSize: 11, fontWeight: 700, background: '#eff6ff', color: '#2563eb', padding: '3px 10px', borderRadius: 999 }}>{T.pricing.premiumTag}</span>
                  </div>
                  <p style={{ fontSize: 13, color: '#5f6671', margin: '0 0 20px' }}>{T.pricing.premiumDesc}</p>
                  <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#0c0e12', letterSpacing: '-0.04em', fontFamily: "'Bricolage Grotesque',sans-serif", marginBottom: 20 }}>
                    {formatEur(PRICE_EUR.premium, locale)} <span style={{ fontSize: 14, fontWeight: 500, color: '#7a818c' }}>{T.pricing.perMonth} · {approxHuf(PRICE_EUR.premium)}</span>
                  </div>
                  <ul className="lp-price-items">
                    {T.pricing.premiumItems.map(f => (
                      <li key={f} className="lp-price-item"><Check size={14} color="#0A7F72" style={{ flexShrink: 0, marginTop: 1 }} />{f}</li>
                    ))}
                  </ul>
                </div>
                <button onClick={openRegister} className="lp-btn lp-btn-teal lp-btn-sm" style={{ width: '100%' }}>{T.pricing.premiumBtn}</button>
              </div>
            </div>
          </div>
        </section>

        {/* ── FAQ ── */}
        <section id="faq" className="lp-sec lp-sec-last">
          <div className="lp-wrap" style={{ maxWidth: 760 }}>
            <div className="lp-sec-head" style={{ marginBottom: 48 }}>
              <h2 className="lp-h2">{T.faq.headline}</h2>
            </div>
            <div className="lp-faq-list">
              {T.faq.items.map(({ q, a }, i) => {
                const isOpen = openFaq === i;
                return (
                  <div key={i} className={`lp-faq-item${isOpen ? ' open' : ''}`}>
                    <button className="lp-faq-trigger" onClick={() => setOpenFaq(isOpen ? null : i)} aria-expanded={isOpen}>
                      <span>{q}</span>
                      <ChevronDown size={16} className={`lp-faq-chevron${isOpen ? ' open' : ''}`} />
                    </button>
                    <div className={`lp-faq-body${isOpen ? ' open' : ''}`} aria-hidden={!isOpen}>
                      <div className="lp-faq-body-inner">
                        <div className="lp-faq-body-content">{a}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── CTA BAND ── */}
        <section style={{ padding: '104px 0 0' }}>
          <div className="lp-cta-band">
            <h2 className="lp-cta-h">{T.cta.headline}</h2>
            <p style={{ color: 'rgba(251,245,234,0.5)', fontSize: 16, margin: '0 0 40px', maxWidth: 360, marginLeft: 'auto', marginRight: 'auto' }}>{T.cta.subtitle}</p>
            <button onClick={openRegister} className="lp-btn lp-btn-light lp-btn-pill">
              {T.cta.btn}
              <span className="lp-arr"><ArrowRight size={18} /></span>
            </button>
            <p style={{ color: 'rgba(251,245,234,0.25)', fontSize: 13, margin: '20px 0 0' }}>{T.cta.note}</p>
          </div>
        </section>

        {/* ── FOOTER ── */}
        <footer className="lp-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: '#1d1d1f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Hammer size={13} color="#fff" />
            </div>
            <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontWeight: 800, fontSize: '0.9rem', color: '#fff', letterSpacing: '-0.02em' }}>OkosSzaki</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
            <a href="/about"       target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: '#5f6671', textDecoration: 'none' }}>{T.footer.about}</a>
            <a href="/impressum"   target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: '#5f6671', textDecoration: 'none' }}>{T.footer.imprint}</a>
            <a href="/adatkezeles" target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: '#5f6671', textDecoration: 'none' }}>{T.footer.privacy}</a>
            <a href="/aszf"        target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: '#5f6671', textDecoration: 'none' }}>{T.footer.terms}</a>
            {analyticsConfigured() && (
              <button type="button" onClick={openConsentBanner} style={{ fontSize: 13, color: '#5f6671', background: 'none', border: 0, padding: 0, minHeight: 44, cursor: 'pointer', fontFamily: 'inherit' }}>{T.cookie.settings}</button>
            )}
            <span style={{ fontSize: 13, color: '#3d3d3f' }}>© {new Date().getFullYear()} MPPM Consulting Kft.</span>
          </div>
        </footer>

      </div>

      {/* ── MOBILE SHEET ── */}
      {mobileMenuOpen && (
        <>
          <div className="lp-overlay" onClick={() => setMobileMenuOpen(false)} aria-hidden="true" />
          <div
            role="dialog" aria-modal="true" aria-label="Navigáció"
            className="lp-sheet"
            style={dragY ? { transform: `translateY(${dragY}px)`, transition: 'none' } : undefined}
            onPointerDown={onSheetPointerDown}
            onPointerMove={onSheetPointerMove}
            onPointerUp={onSheetPointerUp}
            onPointerCancel={onSheetPointerUp}
          >
            <div className="lp-sheet-handle" />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 20px 12px', borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
              <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontWeight: 800, fontSize: '1rem', color: '#0c0e12', letterSpacing: '-0.02em' }}>{T.nav.menu}</span>
              <button onClick={() => setMobileMenuOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 6, borderRadius: 8, color: '#5f6671', display: 'flex' }}>
                <X size={20} />
              </button>
            </div>
            <nav style={{ display: 'flex', flexDirection: 'column' }}>
              {[{ href: '#features', label: T.nav.features }, { href: '#pricing', label: T.nav.pricing }, { href: '#faq', label: T.nav.faq }, { href: '/about', label: T.nav.about }].map(({ href, label }) => (
                <a key={href} href={href} onClick={() => setMobileMenuOpen(false)}
                  style={{ display: 'block', padding: '14px 20px', fontSize: 16, fontWeight: 600, color: '#0c0e12', textDecoration: 'none', borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
                  {label}
                </a>
              ))}
            </nav>
            <div style={{ display: 'flex', gap: 6, padding: '14px 20px', borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
              {['hu','de','en'].map(loc => (
                <button key={loc} type="button" onClick={() => setLocale(loc)}
                  style={{ flex: 1, padding: '10px 0', borderRadius: 10, background: locale === loc ? '#0c0e12' : '#f1f3f6', color: locale === loc ? '#fff' : '#5f6671', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 800, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {loc}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '16px 20px' }}>
              <button onClick={() => { openLogin(); setMobileMenuOpen(false); }}
                className="lp-btn lp-btn-outline lp-btn-sm" style={{ width: '100%' }}>
                {T.nav.login}
              </button>
              <button onClick={() => { openRegister(); setMobileMenuOpen(false); }}
                className="lp-btn lp-btn-sm" style={{ width: '100%', background: '#0c0e12', color: '#fff' }}>
                {T.nav.register}
              </button>
            </div>
          </div>
        </>
      )}

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} initialView={authViewRef.current} />}
      <CookieBanner />
    </>
  );
}
