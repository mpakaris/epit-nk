'use client';

import React, { useEffect, useRef } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import Sheet from '@/components/mobile/Sheet';
import Modal from '@/components/Modal';
import useMobile from '@/hooks/useMobile';

const I18N = {
  hu: {
    title:      'Üdvözlünk!',
    greeting:   (name) => `Örülünk, hogy itt vagy${name ? `, ${name}` : ''}! 🎉`,
    trialBadge: '14 napos ingyenes Próbaidőszak',
    bullets: [
      'Korlátlan projektek, árajánlatok és felmérések',
      'Kollektíva funkciók teljes hozzáféréssel',
      'Saját weboldal építő',
      'Nincs szükség bankkártyára',
    ],
    trialEnd: (date) => `A próbaidőszak ${date}-ig tart. Utána automatikusan az ingyenes csomagra kerülsz — semmi meglepetés.`,
    cta: 'Kezdjük el!',
  },
  de: {
    title:      'Willkommen!',
    greeting:   (name) => `Schön, dass du da bist${name ? `, ${name}` : ''}! 🎉`,
    trialBadge: '14-tägige kostenlose Testphase',
    bullets: [
      'Unbegrenzte Projekte, Angebote und Aufmaße',
      'Kollektiv-Funktionen mit vollem Zugriff',
      'Eigener Website-Baukasten',
      'Keine Kreditkarte erforderlich',
    ],
    trialEnd: (date) => `Die Testphase läuft bis ${date}. Danach wechselst du automatisch zum kostenlosen Tarif — keine Überraschungen.`,
    cta: 'Los geht\'s!',
  },
  en: {
    title:      'Welcome!',
    greeting:   (name) => `We're glad you're here${name ? `, ${name}` : ''}! 🎉`,
    trialBadge: '14-day free Trial',
    bullets: [
      'Unlimited projects, quotes and surveys',
      'Full access to Collective features',
      'Your own website builder',
      'No credit card required',
    ],
    trialEnd: (date) => `Your trial runs until ${date}. After that you'll automatically switch to the Free plan — no surprises.`,
    cta: 'Let\'s go!',
  },
};

export default function WelcomeModal() {
  const { currentUser, dismissWelcome } = useApp();
  const isMobile = useMobile();
  const firedRef = useRef(false);

  const locale = currentUser?.locale || 'hu';
  const T = I18N[locale] || I18N.hu;

  const firstName = currentUser?.display_name && currentUser.display_name !== currentUser.email
    ? currentUser.display_name.split(' ')[0]
    : null;

  const trialEnd = currentUser?.trial_ends_at
    ? new Date(currentUser.trial_ends_at).toLocaleDateString(
        locale === 'de' ? 'de-DE' : locale === 'en' ? 'en-GB' : 'hu-HU',
        { year: 'numeric', month: 'long', day: 'numeric' }
      )
    : null;

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    const colors = ['#6D3FD1', '#0A7F72', '#2F5BFF', '#FF8A2B', '#B8456B', '#fff'];
    import('canvas-confetti').then(({ default: confetti }) => {
      const end = Date.now() + 2800;
      (function fire() {
        confetti({ particleCount: 7, angle: 60,  spread: 55, origin: { x: 0 }, colors, zIndex: 10003 });
        confetti({ particleCount: 7, angle: 120, spread: 55, origin: { x: 1 }, colors, zIndex: 10003 });
        if (Date.now() < end) requestAnimationFrame(fire);
      })();
    });
  }, []);

  const button = (
        <button
          onClick={dismissWelcome}
          style={{
            height: 60,
            borderRadius: 30,
            border: 'none',
            background: 'linear-gradient(135deg, #E91E8C, #9333EA)',
            color: '#fff',
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontWeight: 800,
            fontSize: 17,
            cursor: 'pointer',
            width: '100%',
            letterSpacing: '-0.01em',
          }}
        >
          {T.cta}
        </button>
  );
  const body = (
    <>
      <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 15, color: 'var(--m-ink-2, #5A6070)', lineHeight: 1.5, marginTop: 2 }}>
        {T.greeting(firstName)}
      </p>

      <div style={{ background: '#F0EBF8', borderRadius: 20, padding: '16px 16px 12px' }}>
        <span style={{ display: 'block', fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 13, color: '#6D3FD1', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 12 }}>
          {T.trialBadge}
        </span>
        {T.bullets.map(item => (
          <div key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
            <CheckCircle2 size={16} color="#6D3FD1" style={{ marginTop: 1, flexShrink: 0 }} />
            <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 14, color: 'var(--m-ink, #0E1116)', lineHeight: 1.5 }}>{item}</span>
          </div>
        ))}
        {trialEnd && (
          <p style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 12, color: 'var(--m-ink-2, #5A6070)', marginTop: 10, marginBottom: 0, borderTop: '1px solid #DDD6F0', paddingTop: 10, lineHeight: 1.5 }}>
            {T.trialEnd(trialEnd)}
          </p>
        )}
      </div>
    </>
  );

  if (!isMobile) {
    return (
      <Modal isOpen onClose={dismissWelcome} title={T.title} maxWidth={460}>
        {body}
        <div style={{ marginTop: 16 }}>{button}</div>
      </Modal>
    );
  }

  return (
    <Sheet isOpen onClose={dismissWelcome} ariaLabel={T.title} zIndex={10002} title={T.title} footer={button}>
      {body}
    </Sheet>
  );
}
