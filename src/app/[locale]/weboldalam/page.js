'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import WebsiteMobile from './mobile/WebsiteMobile';
import SlugSetupMobile from './mobile/SlugSetupMobile';
import WebsiteDesktop from './desktop/WebsiteDesktop';
import { Globe } from 'lucide-react';
import PageSpinner from '@/components/PageSpinner';
import useMobile from '@/hooks/useMobile';

import SlugSetup from './components/SlugSetup';
import { apiFetch } from '@/lib/apiFetch';

// ---- main page component ---------------------------------------------------

export default function WeboldaPage() {
  const t = useTranslations('website');
  const { currentUser, isSuperAdmin, impersonating, activeCollectiveId, dataReady } = useApp();
  const isMobile = useMobile();
  const [website,  setWebsite]  = useState(undefined); // undefined = loading
  const [sections, setSections] = useState([]);

  useEffect(() => {
    if (!dataReady || !currentUser || (isSuperAdmin && !impersonating)) return;
    apiFetch('/api/website')
      .then(r => r.json())
      .then(d => {
        setWebsite(d.website || null);
        setSections(d.sections || []);
      })
      .catch(() => setWebsite(null));
  }, [dataReady, currentUser, isSuperAdmin]);

  if (!dataReady || website === undefined) return <PageSpinner />;

  if (isSuperAdmin && !impersonating) {
    if (!isMobile) {
      return (
        <div className="dk-page dk-mod-weboldalam">
          <header className="dk-mh">
            <span className="dk-gl" aria-hidden="true" />
            <div style={{ flex: 1 }}>
              <span className="dk-kick">{t('websiteLabel')}</span>
              <h1 className="dk-h1">{t('pageHeading')}</h1>
            </div>
          </header>
          <div className="dk-body" style={{ alignItems: 'center', justifyContent: 'center' }}>
            <div className="dk-card" style={{ padding: '40px 32px', textAlign: 'center', maxWidth: 480 }}>
              <Globe size={40} style={{ color: 'var(--text-muted)', marginBottom: 12 }} />
              <h2 style={{ margin: '0 0 8px', fontWeight: 700, fontSize: 20 }}>{t('superadminTitle')}</h2>
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 14 }}>{t('superadminMessage')}</p>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div style={{ maxWidth: 560, margin: '4rem auto', textAlign: 'center', padding: '1rem' }}>
        <Globe size={32} style={{ color: 'var(--text-muted)', marginBottom: '0.75rem' }} />
        <h2 style={{ fontWeight: 700 }}>{t('superadminTitle')}</h2>
        <p style={{ color: 'var(--text-muted)' }}>{t('superadminMessage')}</p>
      </div>
    );
  }

  if (activeCollectiveId && isMobile) {
    return (
      <div style={{ maxWidth: 560, margin: '4rem auto', textAlign: 'center', padding: '1rem' }}>
        <Globe size={48} style={{ color: 'var(--accent)', marginBottom: '1rem', opacity: 0.5 }} />
        <h2 style={{ fontWeight: 800, marginBottom: '0.5rem' }}>{t('collectiveTitle')}</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
          {t('collectiveDesc')}
        </p>
        <span style={{ display: 'inline-block', background: 'var(--accent-light)', color: 'var(--accent)', border: '1px solid var(--accent-border)', borderRadius: 'var(--radius-pill)', padding: '0.3rem 0.9rem', fontSize: '0.8rem', fontWeight: 700 }}>
          {t('collectiveSoon')}
        </span>
      </div>
    );
  }

  if (website === null) {
    if (isMobile) {
      return (
        <SlugSetupMobile
          displayName={currentUser?.display_name || ''}
          onCreated={({ website: w, sections: s }) => { setWebsite(w); setSections(s); }}
        />
      );
    }
    return (
      <SlugSetup
        displayName={currentUser?.display_name || ''}
        onCreated={({ website: w, sections: s }) => { setWebsite(w); setSections(s); }}
      />
    );
  }

  if (isMobile) {
    return (
      <WebsiteMobile
        website={website}
        sections={sections}
      />
    );
  }

  return (
    <WebsiteDesktop
      website={website}
      sections={sections}
    />
  );
}
