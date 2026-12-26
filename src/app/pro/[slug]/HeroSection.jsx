'use client';

import { ChevronDown, ArrowRight } from 'lucide-react';
import { contrastFor, C } from './proShared';

export function HeroSection({ content, website, aboutPhotoUrl, T, i18n }) {
  const hasBg    = !!content.hero_image_url;
  // With a bg image: always dark overlay + white text (for readability)
  // Without a bg image: follow the scheme's darkHero setting
  const isDark   = hasBg || T?.darkHero !== false;
  const accent   = T?.accent    || C.accent;
  const accentRgb= T?.accentRgb || '249,115,22';
  const heroColor= T?.hero      || C.dark;

  const nameColor     = isDark ? '#ffffff'               : (T?.text  || C.text);
  const taglineColor  = isDark ? 'rgba(255,255,255,0.92)' : (T?.text  || C.text);
  const subtitleColor = isDark ? 'rgba(255,255,255,0.75)' : (T?.muted || C.muted);
  const scrollColor   = isDark ? 'rgba(255,255,255,0.3)'  : (T?.muted || C.muted);

  const bgStyle = hasBg
    ? `linear-gradient(to bottom right, rgba(10,15,26,0.55) 0%, rgba(10,15,26,0.78) 100%), url(${content.hero_image_url}) center/cover no-repeat`
    : heroColor;

  return (
    <section className="sp-section" style={{
      minHeight: 'clamp(440px, 65vh, 720px)',
      display: 'flex', alignItems: 'center',
      padding: '5rem 2.5rem',
      marginTop: 20,
      borderRadius: 15,
      position: 'relative', overflow: 'hidden',
      background: bgStyle,
    }}>
      {/* Orb glow (no bg image) */}
      {!hasBg && (
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          background: `radial-gradient(ellipse 70% 70% at 20% 50%, rgba(${accentRgb},${isDark ? '0.14' : '0.08'}) 0%, transparent 70%)`,
        }} />
      )}

      {/* Content — left-aligned in a max-width container */}
      <div style={{ maxWidth: 1060, margin: '0 auto', width: '100%', position: 'relative', zIndex: 1 }}>
        <div style={{ maxWidth: 620 }}>

              {/* Trade badge */}
          {website.trade?.name_hu && (
            <span style={{
              display: 'inline-block', marginBottom: '0.75rem',
              padding: '0.3rem 0.9rem', borderRadius: 99,
              background: 'rgba(255,255,255,0.15)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.3)',
              fontSize: 'clamp(0.7rem, 2vw, 1rem)', fontWeight: 700,
              letterSpacing: '0.06em', textTransform: 'uppercase',
            }}>
              {website.trade.name_hu}
            </span>
          )}

          {/* Name */}
          <h1 style={{
            fontFamily: 'var(--sp-hfont)',
            fontSize: 'clamp(2.2rem, 6vw, 3.5rem)', fontWeight: 'var(--sp-hw, 900)',
            color: nameColor, margin: '0 0 0.75rem', lineHeight: 1.05,
            letterSpacing: 'var(--sp-htrac, -0.03em)',
          }}>
            {website.owner_name}
          </h1>

          {/* Tagline */}
          {content.tagline && (
            <p style={{
              fontSize: 'clamp(1rem, 2.5vw, 1.15rem)', color: taglineColor, fontWeight: 500,
              margin: '0 0 0.5rem', lineHeight: 1.55,
            }}>
              {content.tagline}
            </p>
          )}

          {/* Subtitle */}
          {content.subtitle && (
            <p style={{
              fontSize: '0.925rem', color: subtitleColor,
              margin: '0 0 2rem', lineHeight: 1.7,
            }}>
              {content.subtitle}
            </p>
          )}

          {!content.tagline && !content.subtitle && <div style={{ marginBottom: '2rem' }} />}

          {/* CTA */}
          <button
            type="button"
            onClick={() => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' })}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
              padding: '0.85rem 1.75rem', borderRadius: 99,
              background: accent, color: contrastFor(accentRgb), border: 'none',
              fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer',
              boxShadow: `0 4px 20px rgba(${accentRgb},0.35)`,
              transition: 'opacity 0.15s',
            }}
            onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
            onMouseLeave={e => e.currentTarget.style.opacity = '1'}
          >
            {i18n.heroCta} <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* Scroll hint */}
      <div style={{ position: 'absolute', bottom: '1.5rem', left: '50%', color: scrollColor, animation: 'bounce-y 2.5s ease-in-out infinite' }}>
        <ChevronDown size={18} />
      </div>
    </section>
  );
}
