'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Link as LocaleLink } from '@/navigation';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { useTranslations } from 'next-intl';
import PageSpinner from '@/components/PageSpinner';
import { ArrowLeft, AlertCircle, Check, Loader2 } from 'lucide-react';
import useMobile from '@/hooks/useMobile';
import { LIMIT } from '@/lib/textLimits';

export default function NewClientPage() {
  const isMobile = useMobile();
  const router = useRouter();
  const { loading, dataReady, createClient, isDemoMode } = useApp();
  const t = useTranslations('clients');
  const tf = useTranslations('forms');
  const tc = useTranslations('common');

  const navPrefix = isDemoMode ? '/demo' : '';
  const AppLink = isDemoMode ? Link : LocaleLink;
  const [name, setName]   = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gdpr, setGdpr]   = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isMobile) router.replace(`${navPrefix}/ugyfelek?new=1`);
  }, [isMobile]);

  if (isMobile) return <PageSpinner />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim())  { setError(tf('nameRequired')); return; }
    if (!gdpr)         { setError(t('gdprRequired')); return; }
    setError('');
    setIsSubmitting(true);
    try {
      await createClient({ name: name.trim(), email: email.trim(), phone: phone.trim(), gdprConsent: gdpr });
      router.push(`${navPrefix}/ugyfelek`);
    } catch (err) {
      setError(err.message || t('createError'));
      setIsSubmitting(false);
    }
  };

  if (loading || !dataReady) return <PageSpinner />;

  return (
    <div className="container page-body" style={{ maxWidth: '480px' }}>

      <div style={{ padding: '0.85rem 0 0.25rem' }}>
        <AppLink href={`${navPrefix}/ugyfelek`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.825rem', fontWeight: 600 }}>
          <ArrowLeft size={15} /> {t('back')}
        </AppLink>
      </div>
      <div style={{ marginBottom: '1.5rem', paddingTop: '0.5rem' }}>
        <h1 className="page-title">{tf('newClient')}</h1>
      </div>

      {error && (
        <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <AlertCircle size={18} /><span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label" htmlFor="cl-name">{tf('nameLabel')}</label>
          <input maxLength={LIMIT.name}
            id="cl-name" type="text" className="form-control"
            required autoFocus
            value={name} onChange={e => setName(e.target.value)}
            placeholder={t('namePlaceholder')}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="cl-email">{tf('emailRequired')}</label>
          <input maxLength={LIMIT.email}
            id="cl-email" type="email" className="form-control"
            required
            value={email} onChange={e => setEmail(e.target.value)}
            placeholder={t('emailPlaceholder')}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="cl-phone">{tf('phone')}</label>
          <input maxLength={LIMIT.phone}
            id="cl-phone" type="tel" className="form-control"
            value={phone} onChange={e => setPhone(e.target.value)}
            placeholder={t('phonePlaceholder')}
          />
        </div>

        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', padding: '0.75rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', border: `1px solid ${gdpr ? 'var(--success-border)' : 'var(--border-subtle)'}`, cursor: 'pointer', margin: '1rem 0' }}>
          <input type="checkbox" checked={gdpr} onChange={e => setGdpr(e.target.checked)} style={{ marginTop: '0.15rem', flexShrink: 0, accentColor: 'var(--accent)', width: 16, height: 16 }} />
          <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {tf('gdprConsent')} <span style={{ color: 'var(--danger-text)', fontWeight: 700 }}>*</span>
          </span>
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" className="btn btn-secondary" onClick={() => router.back()}>{tc('cancel')}</button>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting || !gdpr}>
            {isSubmitting ? <><Loader2 size={16} className="animate-spin" />{tc('creating')}</> : <><Check size={16} />{t('createClient')}</>}
          </button>
        </div>

      </form>
    </div>
  );
}
