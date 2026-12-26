'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toSlug } from '@/lib/utils';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

// Change the public link of the website. The API stays the authority on availability.
export default function SlugCard({ website, onSaved, isDemoMode, onDemo }) {
  const t = useTranslations('website');
  const [slug, setSlug] = useState(website.slug || '');
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const timer = useRef(null);
  const latest = useRef(slug);

  const change = (raw) => {
    // toSlug trims a trailing hyphen, which would make "a-b" impossible to type
    const value = raw.toLowerCase().replace(/\s+/g, '-');
    const clean = toSlug(value) + (value.endsWith('-') && toSlug(value) ? '-' : '');
    setSlug(clean);
    latest.current = clean;
    setError(''); setSaved(false); setAvailable(null); setChecking(false);
    clearTimeout(timer.current);
    if (clean.length < 3 || clean === website.slug || isDemoMode) return;
    setChecking(true);
    timer.current = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/website/slug-check?slug=${encodeURIComponent(clean)}`);
        const data = await res.json();
        if (latest.current === clean) setAvailable(!!data.available);
      } catch {
        // the save call checks again
      } finally {
        if (latest.current === clean) setChecking(false);
      }
    }, 500);
  };

  const save = async (e) => {
    e.preventDefault();
    if (isDemoMode) { onDemo(); return; }
    const value = toSlug(slug);
    if (value.length < 3) { setError(t('slugTooShort')); return; }
    if (value === website.slug) return;
    if (available === false) { setError(t('slugAlreadyTaken')); return; }
    setSaving(true); setError('');
    try {
      const res = await apiFetch('/api/website', { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_slug', slug: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || t('savingError')); return; }
      onSaved(data.website);
      setSlug(data.website.slug);
      setSaved(true);
      setAvailable(null);
    } catch {
      setError(t('networkRetry'));
    } finally {
      setSaving(false);
    }
  };

  const changed = toSlug(slug) !== website.slug;

  return (
    <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="dk-m">okosszaki.hu/pro/</span>
        <input maxLength={LIMIT.slug} className="dk-input" value={slug} onChange={e => change(e.target.value)}
          aria-label={t('publicUrlHeading')} style={{ flex: 1, minWidth: 0 }} />
        <button type="submit" className="dk-btn dk-btn-dark" disabled={saving || checking || !changed}>
          {saving ? t('slugSavingButton') : saved ? t('slugSavedButton') : t('slugSaveButton')}
        </button>
      </div>
      {error && <span className="dk-error" role="alert">{error}</span>}
      {!error && changed && available === true && <span className="dk-ok">{t('slugAvailable')}</span>}
      {!error && changed && available === false && <span className="dk-error">{t('slugTakenInline')}</span>}
    </form>
  );
}
