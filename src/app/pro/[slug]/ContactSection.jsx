'use client';

import { useState } from 'react';
import { Phone, Mail, Loader2, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { contrastFor, C } from './proShared';
import PreCheckStep from './PreCheckStep';

export const TikTokIcon = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>
  </svg>
);

export const InstagramIcon = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
  </svg>
);

export const WhatsAppIcon = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M.057 24l1.687-6.163C.786 16.013.25 14.017.25 12 .25 5.634 5.384.5 11.75.5S23.25 5.634 23.25 12s-5.134 11.5-11.5 11.5c-1.95 0-3.81-.493-5.47-1.43L.057 24zm6.597-3.807c1.609.955 3.26 1.523 5.346 1.523 5.374 0 9.75-4.376 9.75-9.75S17.374 2.25 12 2.25 2.25 6.626 2.25 12c0 2.193.637 3.877 1.7 5.47l-.97 3.544 3.674-.821zm10.557-5.048c-.075-.124-.272-.198-.57-.347l-1.742-.857c-.297-.149-.471-.149-.669.15l-.694.996c-.124.173-.297.198-.545.074-1.28-.64-2.126-1.137-2.985-2.577-.223-.374-.05-.571.173-.793l.496-.57c.124-.149.174-.298.025-.521l-.793-1.963c-.223-.546-.47-.446-.669-.446h-.57c-.198 0-.52.074-.793.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074l.025.05c.124.173 1.737 2.747 4.386 3.846.594.248 1.082.397 1.462.521.62.173 1.189.148 1.636.074.496-.074 1.537-.62 1.761-1.24.223-.62.223-1.14.148-1.263z"/>
  </svg>
);

export const ViberIcon = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M11.984 0C5.673 0 .5 4.925.5 11c0 3.27 1.47 6.23 3.813 8.323V22.5l3.266-1.798A12.02 12.02 0 0011.984 22c6.311 0 11.516-4.925 11.516-11S18.295 0 11.984 0zm.016 2c5.238 0 9.5 3.996 9.5 9s-4.262 9-9.5 9c-1.5 0-2.92-.342-4.18-.95l-2.32 1.277v-2.412A8.956 8.956 0 012.5 11C2.5 5.996 6.762 2 12 2zm2.938 5.426c-.174-.043-1.047.207-2.344 1.498-.677.675-1.276 1.475-1.729 2.226-.284.47-.432.872-.397 1.148.044.348.41.798 1.05 1.46.395.41.64.604.864.645.113.02.25-.025.442-.215.193-.19.394-.417.57-.64.174-.22.32-.432.432-.614.146-.237.13-.466-.024-.672-.154-.205-.538-.596-.95-.893-.414-.297-.56-.358-.688-.264a17.94 17.94 0 01-.16.137c-.237.2-.458.256-.658.037-.199-.22-.518-.662-.837-1.143-.318-.481-.59-1.006-.75-1.392-.13-.315-.054-.527.193-.657l.196-.103c.224-.117.427-.32.315-.655-.11-.335-.566-1.24-.748-1.464a.606.606 0 00-.407-.24zm-3.125.574c.12 0 .237.014.35.04l.004.002a6.174 6.174 0 014.734 7.354 6.174 6.174 0 01-6.006 4.78c-.67 0-1.337-.107-1.98-.325l-.034-.012a6.132 6.132 0 01-3.853-3.814 6.166 6.166 0 01.54-5.128A6.179 6.179 0 0111.813 8zm0 1.25a4.932 4.932 0 00-4.195 2.37 4.915 4.915 0 00-.43 4.1 4.882 4.882 0 003.07 3.048l.026.01a4.912 4.912 0 005.33-1.472 4.928 4.928 0 001.06-3.18 4.928 4.928 0 00-4.86-4.876z"/>
  </svg>
);

export function formatHunPhone(raw) {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  let num = digits;
  if (num.startsWith('36')) num = num.slice(2);
  else if (num.startsWith('06')) num = num.slice(2);
  else if (num.startsWith('0')) num = num.slice(1);
  num = num.slice(0, 9);
  let out = '+36';
  if (num.length >= 1) out += ' ' + num.slice(0, 2);
  if (num.length >= 3) out += ' ' + num.slice(2, 5);
  if (num.length >= 6) out += ' ' + num.slice(5, 7);
  if (num.length >= 8) out += ' ' + num.slice(7, 9);
  return out;
}

export function hexToRgb(hex) {
  const h = (hex || '#000000').replace('#', '');
  return `${parseInt(h.slice(0,2),16)},${parseInt(h.slice(2,4),16)},${parseInt(h.slice(4,6),16)}`;
}

export function ContactSection({ content, slug, T, isPremium, photoUrl, i18n }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '', company_site: '' });
  const [next, setNext] = useState(null); // the enquiry's id, when a pre-check is offered
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { setErr(i18n.errNameRequired); return; }
    if (!form.email.trim() && !form.phone.trim()) { setErr(i18n.errContactRequired); return; }
    setSending(true); setErr('');
    try {
      const r = await fetch(`/api/pro/${slug}/contact`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!r.ok) { const d = await r.json(); setErr(d.error || i18n.errGeneric); return; }
      const d = await r.json().catch(() => ({}));
      if (d.precheck) setNext(d.leadId);
      setSent(true);
    } catch { setErr(i18n.errNetwork); }
    finally { setSending(false); }
  };

  // Contact section is always dark — use scheme's dark hero color,
  // or fall back to the scheme's text color (which is always dark) for light schemes
  const bg        = T?.darkHero !== false ? (T?.hero || C.dark) : (T?.text || C.dark);
  const accent    = T?.accent    || C.accent;
  const accentRgb = T?.accentRgb || '249,115,22';
  const iconColor = contrastFor(hexToRgb(bg));

  return (
    <section className="sp-section" style={{ background: bg }} id="contact">
      <div className="sp-container--wide">
        <div className="sp-contact-grid">
          {/* Info */}
          <div>
            <span className="sp-eyebrow" style={{ color: accent }}>{i18n.contactEyebrow}</span>

            {/* Photo + heading 2-col */}
            <div style={{ display: 'grid', gridTemplateColumns: photoUrl ? 'auto 1fr' : '1fr', gap: '1rem', alignItems: 'center', margin: '0.5rem 0 1rem' }}>
              {photoUrl && (
                <img src={photoUrl} alt="" style={{ width: 80, height: 80, borderRadius: '50%', objectFit: 'cover', display: 'block', border: `3px solid rgba(${accentRgb},0.45)`, boxShadow: '0 4px 16px rgba(0,0,0,0.3)', flexShrink: 0 }} />
              )}
              <h2 className="sp-h2" style={{ color: '#ffffff', fontFamily: 'var(--sp-hfont)', fontWeight: 'var(--sp-hw)', letterSpacing: 'var(--sp-htrac)', fontSize: 'clamp(1.5rem, 4vw, 2.25rem)', lineHeight: 1.15, margin: 0 }}>
                {i18n.contactHeading}
              </h2>
            </div>

            <p style={{ color: 'rgba(255,255,255,0.65)', fontSize: '0.9rem', lineHeight: 1.75, margin: '0 0 2rem' }}>
              {i18n.contactSubtitle}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {!isPremium && (
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'rgba(255,255,255,0.65)', lineHeight: 1.6 }}>
                  {i18n.contactNonPremium}
                </p>
              )}
              {isPremium && content.phone && (
                <a href={`tel:${content.phone}`} style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', color: 'rgba(255,255,255,0.88)', textDecoration: 'none', fontSize: '0.95rem' }}>
                  <span style={{ width: 38, height: 38, borderRadius: '50%', background: `rgba(${accentRgb},0.18)`, border: `1px solid rgba(${accentRgb},0.35)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Phone size={15} style={{ color: iconColor }} />
                  </span>
                  {content.phone}
                </a>
              )}
              {content.email && (
                <a href={`mailto:${content.email}`} style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', color: 'rgba(255,255,255,0.88)', textDecoration: 'none', fontSize: '0.95rem' }}>
                  <span style={{ width: 38, height: 38, borderRadius: '50%', background: `rgba(${accentRgb},0.18)`, border: `1px solid rgba(${accentRgb},0.35)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Mail size={15} style={{ color: iconColor }} />
                  </span>
                  {content.email}
                </a>
              )}
              {isPremium && content.whatsapp && (
                <a href={`https://wa.me/${content.whatsapp.replace(/[^0-9+]/g, '')}`} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', color: 'rgba(255,255,255,0.88)', textDecoration: 'none', fontSize: '0.95rem' }}>
                  <span style={{ width: 38, height: 38, borderRadius: '50%', background: `rgba(${accentRgb},0.18)`, border: `1px solid rgba(${accentRgb},0.35)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: iconColor }}>
                    <WhatsAppIcon size={16} />
                  </span>
                  WhatsApp
                </a>
              )}
              {isPremium && content.viber && (
                <a href={`viber://chat?number=${content.viber.replace(/[^0-9+]/g, '')}`} style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', color: 'rgba(255,255,255,0.88)', textDecoration: 'none', fontSize: '0.95rem' }}>
                  <span style={{ width: 38, height: 38, borderRadius: '50%', background: `rgba(${accentRgb},0.18)`, border: `1px solid rgba(${accentRgb},0.35)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: iconColor }}>
                    <ViberIcon size={16} />
                  </span>
                  Viber
                </a>
              )}
              {isPremium && content.tiktok && (
                <a href={`https://www.tiktok.com/@${content.tiktok.replace(/^@/,'')}`} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', color: 'rgba(255,255,255,0.88)', textDecoration: 'none', fontSize: '0.95rem' }}>
                  <span style={{ width: 38, height: 38, borderRadius: '50%', background: `rgba(${accentRgb},0.18)`, border: `1px solid rgba(${accentRgb},0.35)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: iconColor }}>
                    <TikTokIcon size={16} />
                  </span>
                  TikTok
                </a>
              )}
              {isPremium && content.instagram && (
                <a href={`https://www.instagram.com/${content.instagram.replace(/^@/,'')}/`} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', color: 'rgba(255,255,255,0.88)', textDecoration: 'none', fontSize: '0.95rem' }}>
                  <span style={{ width: 38, height: 38, borderRadius: '50%', background: `rgba(${accentRgb},0.18)`, border: `1px solid rgba(${accentRgb},0.35)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: iconColor }}>
                    <InstagramIcon size={16} />
                  </span>
                  Instagram
                </a>
              )}
            </div>
          </div>

          {/* Form */}
          <div style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 15, padding: '1.75rem', marginTop: '2rem' }}>
            {next ? (
              <PreCheckStep slug={slug} leadId={next} firstText={form.message} accent={accent} accentRgb={accentRgb} i18n={i18n} />
            ) : sent ? (
              <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                <CheckCircle2 size={44} style={{ color: '#22c55e', marginBottom: '1rem' }} />
                <h3 style={{ color: '#ffffff', fontWeight: 700, margin: '0 0 0.5rem', fontSize: '1.1rem' }}>{i18n.formSuccessHeading}</h3>
                <p style={{ color: 'rgba(255,255,255,0.6)', margin: 0, fontSize: '0.875rem' }}>{i18n.formSuccessBody}</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {[
                  { label: i18n.formNameLabel,  key: 'name',  type: 'text',  ph: i18n.formNamePlaceholder },
                  { label: i18n.formEmailLabel, key: 'email', type: 'email', ph: i18n.formEmailPlaceholder },
                  { label: i18n.formPhoneLabel, key: 'phone', type: 'tel',   ph: i18n.formPhonePlaceholder },
                ].map(f => (
                  <div key={f.key}>
                    <label style={{ display: 'block', fontSize: '0.775rem', fontWeight: 600, color: 'rgba(255,255,255,0.7)', marginBottom: '0.35rem', letterSpacing: '0.03em' }}>{f.label}</label>
                    <input maxLength={LIMIT.name} className="sp-input" type={f.type} value={form[f.key]}
                      onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))}
                      onBlur={f.type === 'tel' ? e => setForm(p => ({ ...p, phone: formatHunPhone(e.target.value) })) : undefined}
                      placeholder={f.ph} />
                  </div>
                ))}
                <div>
                  <label style={{ display: 'block', fontSize: '0.775rem', fontWeight: 600, color: 'rgba(255,255,255,0.7)', marginBottom: '0.35rem', letterSpacing: '0.03em' }}>{i18n.formMessageLabel}</label>
                  <textarea maxLength={LIMIT.text} className="sp-input" rows={3} value={form.message} onChange={e => setForm(p => ({ ...p, message: e.target.value }))} placeholder={i18n.formMessagePlaceholder} style={{ resize: 'none' }} />
                </div>
                {/* Hidden from people; bots fill it */}
                <input name="company_site" maxLength={200} tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.company_site}
                  onChange={e => setForm(p => ({ ...p, company_site: e.target.value }))} style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} />
                {err && (
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#fca5a5', display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                    <AlertCircle size={13} /> {err}
                  </p>
                )}
                <button type="submit" disabled={sending} style={{
                  padding: '0.875rem', borderRadius: 12, background: accent,
                  color: contrastFor(accentRgb), border: 'none', fontSize: '0.95rem', fontWeight: 700,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                  opacity: sending ? 0.7 : 1,
                }}>
                  {sending ? <><Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> {i18n.formSending}</> : <>{i18n.formSubmit} <ArrowRight size={15} /></>}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
