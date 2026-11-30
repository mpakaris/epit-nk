'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { LANDING_I18N } from '@/lib/landingI18n';

const FADE_MS    = 260;
const ADVANCE_MS = 5500;

export default function TestimonialsCarousel({ locale = 'hu' }) {
  const T     = (LANDING_I18N[locale] || LANDING_I18N.hu).testimonials;
  const items = T.items;
  const count = items.length;

  const [current, setCurrent] = useState(0);
  const [faded,   setFaded]   = useState(false);
  const fadeTimer = useRef(null);

  const goTo = useCallback((idx) => {
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    setFaded(true);
    fadeTimer.current = setTimeout(() => {
      setCurrent(idx);
      setFaded(false);
      fadeTimer.current = null;
    }, FADE_MS);
  }, []);

  useEffect(() => () => { if (fadeTimer.current) clearTimeout(fadeTimer.current); }, []);

  // Auto-advance restarts every time the visible slide changes
  useEffect(() => {
    const timer = setTimeout(() => goTo((current + 1) % count), ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [current, count, goTo]);

  const prev = useCallback(() => goTo((current - 1 + count) % count), [current, count, goTo]);
  const next = useCallback(() => goTo((current + 1) % count), [current, count, goTo]);

  // Touch swipe
  const touchX = useRef(null);
  const onTouchStart = (e) => { touchX.current = e.touches[0].clientX; };
  const onTouchEnd   = (e) => {
    if (touchX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) > 44) dx < 0 ? next() : prev();
  };

  const item = items[current];

  return (
    <section
      style={{ background: '#0E1116', padding: '80px 24px' }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div style={{ maxWidth: 680, margin: '0 auto' }}>

        {/* Eyebrow */}
        <p style={{
          textAlign: 'center',
          fontSize: 12, fontWeight: 600,
          color: 'rgba(255,255,255,0.3)',
          letterSpacing: '0.07em', textTransform: 'uppercase',
          margin: '0 0 52px',
          fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        }}>
          {T.heading}
        </p>

        {/* Slide — fades as one block */}
        <div style={{
          transition: `opacity ${FADE_MS}ms ease`,
          opacity: faded ? 0 : 1,
          minHeight: 180,
        }}>
          {/* Decorative quote mark */}
          <div
            aria-hidden="true"
            style={{
              fontFamily: "'Bricolage Grotesque', sans-serif",
              fontSize: 80, lineHeight: 1,
              color: '#0A7F72',
              height: 48, overflow: 'hidden',
              marginBottom: 20,
              userSelect: 'none',
            }}
          >
            &ldquo;
          </div>

          {/* Quote */}
          <p style={{
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            fontSize: 'clamp(1.05rem, 2vw, 1.3rem)',
            fontWeight: 400,
            color: 'rgba(255,255,255,0.86)',
            lineHeight: 1.72,
            margin: '0 0 32px',
            letterSpacing: '-0.01em',
          }}>
            {item.quote}
          </p>

          {/* Attribution */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>

            {/* Avatar */}
            <div style={{
              width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
              background: '#1A1E26',
              border: '1px solid rgba(10,127,114,0.4)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: "'Bricolage Grotesque', sans-serif",
              fontWeight: 700, fontSize: 15,
              color: '#5DBFB7',
              letterSpacing: '-0.02em',
            }}>
              {item.name[0]}
            </div>

            {/* Name */}
            <span style={{
              fontFamily: "'Bricolage Grotesque', sans-serif",
              fontWeight: 700, fontSize: 15,
              color: '#fff', letterSpacing: '-0.02em',
            }}>
              {item.name}
            </span>

            {/* Dot separator */}
            <span style={{
              width: 3, height: 3, borderRadius: '50%',
              background: 'rgba(255,255,255,0.18)', flexShrink: 0,
            }} />

            {/* Job */}
            <span style={{
              fontSize: 13, fontWeight: 500,
              color: 'rgba(255,255,255,0.38)',
              fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            }}>
              {item.job}
            </span>

            {/* Feature tag */}
            <span style={{
              fontSize: 11, fontWeight: 700,
              padding: '3px 10px', borderRadius: 980,
              background: 'rgba(10,127,114,0.18)',
              color: '#5DBFB7',
              border: '1px solid rgba(10,127,114,0.32)',
              fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
              letterSpacing: 0,
            }}>
              {item.feature}
            </span>

          </div>
        </div>

        {/* Navigation */}
        <div style={{
          display: 'flex', alignItems: 'center',
          justifyContent: 'center', gap: 20,
          marginTop: 48,
        }}>

          <NavArrow dir="prev" onClick={prev} />

          {/* Dots */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {items.map((_, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                aria-label={`Slide ${i + 1}`}
                style={{
                  height: 6,
                  width: i === current ? 24 : 6,
                  borderRadius: 3,
                  background: i === current ? '#0A7F72' : 'rgba(255,255,255,0.2)',
                  border: 'none', padding: 0,
                  cursor: i === current ? 'default' : 'pointer',
                  transition: 'width 0.35s cubic-bezier(0.25,1,0.5,1), background 0.3s ease',
                  flexShrink: 0,
                }}
              />
            ))}
          </div>

          <NavArrow dir="next" onClick={next} />

        </div>
      </div>
    </section>
  );
}

function NavArrow({ dir, onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      aria-label={dir === 'prev' ? 'Previous' : 'Next'}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: 36, height: 36, borderRadius: '50%',
        background: hovered ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.07)',
        border: '1px solid rgba(255,255,255,0.1)',
        color: hovered ? '#fff' : 'rgba(255,255,255,0.45)',
        cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'background 0.15s ease, color 0.15s ease',
        flexShrink: 0,
      }}
    >
      {dir === 'prev' ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
    </button>
  );
}
