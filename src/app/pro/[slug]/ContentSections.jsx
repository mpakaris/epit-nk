'use client';

import { Award, Play, Star, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import Lightbox from '@/components/Lightbox';
import { C } from './proShared';

export function AboutSection({ content, T, i18n }) {
  if (!content.text && !content.photo_url) return null;
  return (
    <section className="sp-section" style={{ background: T?.light || C.white }} id="rolam">
      <div className="sp-container--wide">
        <div style={{
          display: 'grid',
          gridTemplateColumns: content.photo_url ? 'minmax(220px, 300px) 1fr' : '1fr',
          gap: '3rem',
          alignItems: 'start',
        }}
          className="sp-about-2col"
        >
          {/* Left — image */}
          {content.photo_url && (
            <img
              src={content.photo_url} alt={i18n.profilePhotoAlt}
              style={{
                width: '100%', height: 340, borderRadius: 15,
                objectFit: 'cover', display: 'block',
                boxShadow: '0 12px 40px rgba(0,0,0,0.12)',
              }}
            />
          )}

          {/* Right — all text */}
          <div>
            <span className="sp-eyebrow">{i18n.aboutEyebrow}</span>
            <h2 className="sp-h2">{i18n.aboutHeading}</h2>
            {content.text && (
              <p className="sp-lead" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{content.text}</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function ServicesSection({ content, T, isPremium }) {
  const all   = (content.items || []).filter(i => i.title);
  const items = isPremium ? all.slice(0, 8) : all.slice(0, 3);
  if (!items.length) return null;
  return (
    <section className="sp-section" style={{ background: T?.slate || C.slate }} id="szolgaltatasok">
      <div className="sp-container--wide">
        <div style={{ marginBottom: '2.5rem' }}>
          <span className="sp-eyebrow">Szolgáltatások</span>
          <h2 className="sp-h2">Mit vállalok</h2>
        </div>
        <div className="sp-services-cols">
          {items.map((item, i) => (
            <div key={i} className="sp-service-item">
              <span className="sp-service-num">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <p style={{ margin: '0 0 0.3rem', fontWeight: 700, fontSize: '1rem', color: T?.text || C.text, lineHeight: 1.3 }}>{item.title}</p>
                {item.description && <p style={{ margin: 0, fontSize: '0.875rem', color: T?.muted || C.muted, lineHeight: 1.65 }}>{item.description}</p>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function CertificationsSection({ content, T, i18n }) {
  const items = (content.items || []).filter(i => i.title);
  if (!items.length) return null;
  return (
    <section className="sp-section" style={{ background: T?.light || C.white }} id="kepesitesek">
      <div className="sp-container--wide">
        <span className="sp-eyebrow">{i18n.certsEyebrow}</span>
        <h2 className="sp-h2">{i18n.certsHeading}</h2>
        <div className="sp-certs-grid">
          {items.map((item, i) => (
            <div key={i} style={{
              display: 'flex', gap: '1rem', alignItems: 'flex-start',
              padding: '1rem 1.25rem', borderRadius: 15,
              background: T?.slate || C.slate, border: `1px solid ${T?.border || C.border}`,
            }}>
              <Award size={18} style={{ color: T?.accent || C.accent, flexShrink: 0, marginTop: 2 }} />
              <div>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem', color: T?.text || C.text }}>{item.title}</p>
                {(item.issuer || item.year) && (
                  <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: T?.muted || C.muted }}>
                    {[item.issuer, item.year].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function GallerySection({ content, T }) {
  const items = (content.items || []).filter(i => i.url);
  const [lightbox, setLightbox] = useState(null);
  if (!items.length) return null;

  return (
    <section className="sp-section" style={{ background: T?.slate || C.slate, overflow: 'visible' }} id="galeria">
      <div className="sp-container--wide" style={{ marginBottom: '1.5rem' }}>
        <span className="sp-eyebrow">Galéria</span>
        <h2 className="sp-h2">Munkáim</h2>
      </div>

      <div className="sp-container--wide">
        {(() => {
          const images = items.map((it, i) => ({ ...it, _i: i })).filter(it => it.type !== 'video');
          const videos = items.map((it, i) => ({ ...it, _i: i })).filter(it => it.type === 'video');
          const renderThumb = (item) => (
            <button key={item._i} type="button" onClick={() => setLightbox(item._i)} style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', border: 'none', padding: 0, cursor: 'pointer', display: 'block', width: '100%' }}>
              {item.type === 'video' ? (
                <video src={item.url} muted preload="metadata" playsInline style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', display: 'block', pointerEvents: 'none' }} />
              ) : (
                <img src={item.url} alt={item.caption || ''} style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', display: 'block' }} loading="lazy" />
              )}
              {item.type === 'video' && (
                <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.25)' }}>
                  <Play size={22} style={{ color: '#fff', filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.5))' }} />
                </span>
              )}
              {item.caption && (
                <p style={{ position: 'absolute', bottom: 0, left: 0, right: 0, margin: 0, padding: '0.4rem 0.6rem', fontSize: '0.7rem', color: '#fff', background: 'linear-gradient(transparent, rgba(0,0,0,0.6))', textAlign: 'left' }}>{item.caption}</p>
              )}
            </button>
          );
          return (
            <>
              {images.length > 0 && <div className="sp-gallery-grid">{images.map(renderThumb)}</div>}
              {images.length > 0 && videos.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '1.25rem 0' }}>
                  <div style={{ flex: 1, height: 1, background: T?.border || C.border }} />
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: T?.muted || C.muted }}>Videók</span>
                  <div style={{ flex: 1, height: 1, background: T?.border || C.border }} />
                </div>
              )}
              {videos.length > 0 && <div className="sp-gallery-grid">{videos.map(renderThumb)}</div>}
            </>
          );
        })()}
      </div>

      {lightbox !== null && (
        <Lightbox media={items} startIndex={lightbox} onClose={() => setLightbox(null)} />
      )}
    </section>
  );
}

export function normalisePricingCards(content) {
  const raw = content.items || [];
  return raw.map(item =>
    item.entries !== undefined
      ? item
      : { title: item.service || '', vat: 'gross', entries: item.price ? [{ label: item.note || '', price: item.price, unit: item.unit || 'm²' }] : [] }
  ).filter(c => c.title || c.entries?.length);
}

export function PricingSection({ content, T }) {
  const cards = normalisePricingCards(content);
  if (!cards.length) return null;
  return (
    <section className="sp-section" style={{ background: T?.light || C.white }} id="arak">
      <div className="sp-container--wide">
        <span className="sp-eyebrow">Áraink</span>
        <h2 className="sp-h2">Díjszabás</h2>
        <div className="sp-pricing-grid sp-pricing-grid-3">
          {cards.map((card, i) => (
            <div key={i} style={{ background: T?.slate || C.slate, border: `1px solid ${T?.border || C.border}`, borderRadius: 15, padding: '1.1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem', color: T?.text || C.text }}>{card.title}</p>
                <span style={{ fontSize: '0.62rem', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: 99, whiteSpace: 'nowrap', flexShrink: 0, background: card.vat === 'net' ? 'rgba(14,165,233,0.12)' : 'rgba(22,163,74,0.12)', color: card.vat === 'net' ? '#0284c7' : '#16a34a', border: `1px solid ${card.vat === 'net' ? 'rgba(14,165,233,0.3)' : 'rgba(22,163,74,0.3)'}` }}>
                  {card.vat === 'net' ? 'Nettó' : 'Bruttó'}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {(card.entries || []).filter(e => e.label || e.price).map((entry, j, arr) => (
                  <div key={j} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', padding: '0.35rem 0', borderBottom: j < arr.length - 1 ? `1px solid ${T?.border || C.border}` : 'none' }}>
                    <span style={{ fontSize: '0.875rem', color: T?.text || C.text }}>{entry.label}</span>
                    {entry.price && (
                      <span style={{ fontWeight: 700, fontSize: '0.9rem', color: T?.text || C.text, whiteSpace: 'nowrap' }}>
                        {parseInt(entry.price).toLocaleString('hu-HU')} Ft
                        {entry.unit && entry.unit !== 'átalány' && <span style={{ fontSize: '0.7rem', fontWeight: 400, color: T?.muted || C.muted }}>/{entry.unit}</span>}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p style={{ marginTop: '1rem', fontSize: '0.775rem', color: T?.muted || C.muted }}>* Árak tájékoztató jellegűek.</p>
      </div>
    </section>
  );
}

export function TestimonialsSection({ content, T, i18n }) {
  const items = (content.items || []).filter(i => i.text);
  if (!items.length) return null;
  return (
    <section className="sp-section" style={{ background: T?.slate || C.slate }} id="velemenyek">
      <div className="sp-container--wide">
        <span className="sp-eyebrow">{i18n.testimonialsEyebrow}</span>
        <h2 className="sp-h2">{i18n.testimonialsHeading}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }} className="sp-testimonials-grid">
          {items.map((item, i) => (
            <div key={i} style={{
              background: T?.light || C.white, borderRadius: 15,
              padding: '1.5rem', position: 'relative',
              boxShadow: '0 2px 12px rgba(0,0,0,0.05)',
            }}>
              <div style={{ display: 'flex', gap: '0.15rem', marginBottom: '0.85rem' }}>
                {[1,2,3,4,5].slice(0, item.rating || 5).map(n => <Star key={n} size={13} style={{ color: T?.accent || C.accent, fill: T?.accent || C.accent }} />)}
              </div>
              <p style={{ margin: '0 0 1rem', fontSize: '0.95rem', color: T?.text || C.text, lineHeight: 1.75, fontStyle: 'italic' }}>
                "{item.text}"
              </p>
              {item.name && (
                <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 700, color: T?.muted || C.muted }}>— {item.name}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FaqSection({ content, T }) {
  const items = (content.items || []).filter(i => i.question);
  const [open, setOpen] = useState(null);
  if (!items.length) return null;
  return (
    <section className="sp-section" style={{ background: T?.light || C.white }} id="gyik">
      <div className="sp-container--wide">
        <span className="sp-eyebrow">GYIK</span>
        <h2 className="sp-h2">Gyakori kérdések</h2>
        <div className="sp-faq-grid">
          {items.map((item, i) => (
            <div key={i} style={{
              borderRadius: 15, overflow: 'hidden',
              border: `1px solid ${open === i ? (T?.accent || C.accent) : (T?.border || C.border)}`,
              transition: 'border-color 0.15s',
            }}>
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                style={{
                  width: '100%',
                  background: open === i
                    ? `rgba(${T?.accentRgb || '249,115,22'}, 0.08)`
                    : (T?.light || C.white),
                  border: 'none', cursor: 'pointer', textAlign: 'left',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '1rem 1.25rem', gap: '0.75rem',
                  transition: 'background 0.15s',
                }}
              >
                <span style={{ fontWeight: 600, fontSize: '0.925rem', color: T?.text || C.text }}>{item.question}</span>
                {open === i
                  ? <ChevronUp size={16} style={{ color: T?.accent || C.accent, flexShrink: 0 }} />
                  : <ChevronDown size={16} style={{ color: T?.muted || C.muted, flexShrink: 0 }} />}
              </button>
              {open === i && (
                <div style={{ padding: '0 1.25rem 1.1rem', borderTop: `1px solid ${T?.border || C.border}` }}>
                  <p style={{ margin: '0.8rem 0 0', fontSize: '0.9rem', color: T?.muted || C.muted, lineHeight: 1.75 }}>{item.answer}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
