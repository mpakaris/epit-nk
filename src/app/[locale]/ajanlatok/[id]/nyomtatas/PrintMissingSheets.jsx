'use client';

import { useState } from 'react';
import Modal from '@/components/Modal';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import useClientRights from '@/hooks/useClientRights';
import { useApp } from '@/context/AppContext';

// ─── Missing fields sheet / modal ─────────────────────────────────────────────
export function MissingSheet({ profile, checklist, navPrefix, quoteId, onClose, onSaved, t, isModal }) {
  const profileItems = checklist.filter(c => c.isProfile && !c.ok);

  const initial = {
    company_name: profile?.company_name || '',
    first_name:   profile?.first_name   || '',
    last_name:    profile?.last_name    || '',
    tax_number:   profile?.tax_number   || '',
    phone:        profile?.phone        || '',
    bank_account: profile?.bank_account || '',
    bank_name:    profile?.bank_name    || '',
  };
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saved,  setSaved]  = useState(false);
  const [error,  setError]  = useState('');

  const hasChanges = Object.keys(form).some(k => form[k] !== initial[k]);

  const handleSave = async () => {
    setSaving(true); setError('');
    try {
      const res = await apiFetch('/api/auth/profile', { quiet: true,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || t('errorGeneral')); return; }
      const fresh = await apiFetch('/api/auth/profile', { quiet: true }).then(r => r.json());
      setSaved(true);
      onSaved(fresh.profile || null);
      setTimeout(() => { setSaved(false); onClose(); }, 1000);
    } catch { setError(t('errorNetwork')); }
    finally { setSaving(false); }
  };

  const LBL = { fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070' };

  const field = (key, label, placeholder, type = 'text') => (
    <label key={key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={LBL}>{label}</span>
      <input maxLength={LIMIT.address} type={type} value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} placeholder={placeholder} className="dk-input" />
    </label>
  );

  const body = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p style={{ fontSize: 14, color: '#5A5F68', margin: 0 }}>{t('missingSheetBody')}</p>
      {profileItems.some(i => i.key === 'name') && <>
        {field('company_name', t('labelCompanyName'), 'Nemes Renováló Kft.')}
        {field('last_name',    t('labelLastName'),    'Nemes')}
        {field('first_name',   t('labelFirstName'),   'Péter')}
      </>}
      {profileItems.some(i => i.key === 'tax')  && field('tax_number',   t('checkTax'),   '12345678-2-41')}
      {profileItems.some(i => i.key === 'phone') && field('phone',       t('checkPhone'), '+36 70 …', 'tel')}
      {profileItems.some(i => i.key === 'bank')  && <>
        {field('bank_account', t('checkBank'),     '12345678-12345678-12345678')}
        {field('bank_name',    t('labelBankName'), 'OTP Bank')}
      </>}
      {error && <span style={{ fontSize: 13, fontWeight: 600, color: '#9B1C1C' }}>{error}</span>}
      {profileItems.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
          <button type="button" className="dk-btn" onClick={handleSave} disabled={saving || saved || !hasChanges} style={{ background: '#0E1116', color: '#fff', opacity: !hasChanges || saving ? 0.4 : 1 }}>
            {saved ? t('savedOk') : saving ? t('savingProfile') : t('saveProfile')}
          </button>
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <Modal isOpen onClose={onClose} title={t('missingSheetTitle')}>
        {body}
      </Modal>
    );
  }

  return (
    <Sheet onClose={() => !saving && onClose()} ariaLabel={t('missingSheetTitle')} maxHeight="96svh">
      <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, color: '#0E1116' }}>{t('missingSheetTitle')}</span>
      {body}
    </Sheet>
  );
}

// ─── Client / offer fields sheet / modal ─────────────────────────────────────
export function ClientSheet({ quote, offerMissing, onClose, onSaved, t, isModal }) {
  const canSetClient = useClientRights(quote?.collective_id);
  const { clients } = useApp();

  const initial = {
    client_id:        quote?.client_id        || '',
    offer_number:     quote?.offer_number     || '',
    valid_until:      quote?.valid_until      || '',
    offer_terms_text: quote?.offer_terms_text || '',
  };
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saved,  setSaved]  = useState(false);
  const [error,  setError]  = useState('');

  const hasChanges = Object.keys(form).some(k => form[k] !== initial[k]);

  const handleSave = async () => {
    setSaving(true); setError('');
    try {
      const payload = { ...form, client_id: form.client_id || null };
      const res = await apiFetch(`/api/quotes/${quote.id}`, { quiet: true,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || t('errorGeneral')); return; }
      const data = await res.json();
      setSaved(true);
      onSaved(data.quote || { ...quote, ...form });
      setTimeout(() => { setSaved(false); onClose(); }, 1000);
    } catch { setError(t('errorNetwork')); }
    finally { setSaving(false); }
  };

  const LBL = { fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070' };
  const needsClient = offerMissing.some(i => i.key === 'client');
  const needsNum    = offerMissing.some(i => i.key === 'num');
  const needsValid  = offerMissing.some(i => i.key === 'valid');
  const needsTerms  = offerMissing.some(i => i.key === 'terms');

  const body = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {needsClient && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={LBL}>{t('checkClient')}</span>
          <select value={form.client_id} onChange={e => setForm(f => ({ ...f, client_id: e.target.value }))} className="dk-input" style={{ appearance: 'none' }}>
            <option value="">– {t('noClient')} –</option>
            {(canSetClient ? clients || [] : []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      {needsNum && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={LBL}>{t('checkOfferNum')}</span>
          <input maxLength={LIMIT.code} value={form.offer_number} onChange={e => setForm(f => ({ ...f, offer_number: e.target.value }))} placeholder="2024/001" className="dk-input" />
        </label>
      )}
      {needsValid && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={LBL}>{t('checkValidUntil')}</span>
          <input type="date" value={form.valid_until} onChange={e => setForm(f => ({ ...f, valid_until: e.target.value }))} className="dk-input" />
        </label>
      )}
      {needsTerms && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={LBL}>{t('checkTerms')}</span>
          <textarea maxLength={LIMIT.long} value={form.offer_terms_text} onChange={e => setForm(f => ({ ...f, offer_terms_text: e.target.value }))} placeholder="…" rows={3} className="dk-input" style={{ height: 'auto', padding: '12px 16px', resize: 'vertical' }} />
        </label>
      )}
      {error && <span style={{ fontSize: 13, fontWeight: 600, color: '#9B1C1C' }}>{error}</span>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
        <button type="button" className="dk-btn" onClick={handleSave} disabled={saving || saved || !hasChanges} style={{ background: '#0E1116', color: '#fff', opacity: !hasChanges || saving ? 0.4 : 1 }}>
          {saved ? t('savedOk') : saving ? t('savingProfile') : t('saveProfile')}
        </button>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <Modal isOpen onClose={onClose} title={t('missingClientTitle')}>
        {body}
      </Modal>
    );
  }

  return (
    <Sheet onClose={() => !saving && onClose()} ariaLabel={t('missingClientTitle')} maxHeight="96svh">
      <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, color: '#0E1116' }}>{t('missingClientTitle')}</span>
      {body}
    </Sheet>
  );
}

// ─── Combined missing-info modal (desktop) ────────────────────────────────────
export function CombinedMissingModal({ profile, checklist, quote, clients, onClose, onSavedProfile, onSavedQuote, onDownload, t }) {
  const canSetClient = useClientRights(quote?.collective_id);
  const profileItems = checklist.filter(c => c.isProfile && !c.ok);
  const offerItems   = checklist.filter(c => !c.isProfile && !c.ok);

  const profileInitial = {
    company_name: profile?.company_name || '',
    first_name:   profile?.first_name   || '',
    last_name:    profile?.last_name    || '',
    tax_number:   profile?.tax_number   || '',
    phone:        profile?.phone        || '',
    bank_account: profile?.bank_account || '',
    bank_name:    profile?.bank_name    || '',
  };
  const offerInitial = {
    client_id:        quote?.client_id        || '',
    offer_number:     quote?.offer_number     || '',
    valid_until:      quote?.valid_until      || '',
    offer_terms_text: quote?.offer_terms_text || '',
  };

  const [profileForm, setProfileForm] = useState(profileInitial);
  const [offerForm,   setOfferForm]   = useState(offerInitial);
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState('');

  const LBL = { fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070' };

  const handleSaveAndDownload = async () => {
    setSaving(true); setError('');
    try {
      if (profileItems.length > 0) {
        const r = await apiFetch('/api/auth/profile', { quiet: true, method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profileForm) });
        if (!r.ok) { const d = await r.json().catch(() => ({})); setError(d.error || t('errorGeneral')); return; }
        const fresh = await apiFetch('/api/auth/profile', { quiet: true }).then(r => r.json());
        onSavedProfile(fresh.profile || null);
      }
      if (offerItems.length > 0) {
        const r = await apiFetch(`/api/quotes/${quote.id}`, { quiet: true, method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...offerForm, client_id: offerForm.client_id || null }) });
        if (!r.ok) { const d = await r.json().catch(() => ({})); setError(d.error || t('errorGeneral')); return; }
        const data = await r.json();
        onSavedQuote(data.quote || { ...quote, ...offerForm });
      }
      onDownload();
    } catch { setError(t('errorNetwork')); }
    finally { setSaving(false); }
  };

  return (
    <Modal isOpen onClose={onClose} title={t('warnSheetTitle')} maxWidth="520px">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <p style={{ fontSize: 14, color: '#5A5F68', margin: 0 }}>{t('warnSheetBody')}</p>

        {profileItems.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span style={{ ...LBL, color: '#0E1116', fontSize: 12 }}>{t('missingConstructorTitle')}</span>
            {profileItems.some(i => i.key === 'name') && <>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={LBL}>{t('labelCompanyName')}</span>
                <input maxLength={LIMIT.name} value={profileForm.company_name} onChange={e => setProfileForm(f => ({ ...f, company_name: e.target.value }))} placeholder="Nemes Renováló Kft." className="dk-input" />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={LBL}>{t('labelLastName')}</span>
                  <input maxLength={LIMIT.name} value={profileForm.last_name} onChange={e => setProfileForm(f => ({ ...f, last_name: e.target.value }))} placeholder="Nemes" className="dk-input" />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={LBL}>{t('labelFirstName')}</span>
                  <input maxLength={LIMIT.name} value={profileForm.first_name} onChange={e => setProfileForm(f => ({ ...f, first_name: e.target.value }))} placeholder="Péter" className="dk-input" />
                </label>
              </div>
            </>}
            {profileItems.some(i => i.key === 'tax')   && <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>{t('checkTax')}</span><input maxLength={LIMIT.code} value={profileForm.tax_number}   onChange={e => setProfileForm(f => ({ ...f, tax_number:   e.target.value }))} placeholder="12345678-2-41"              className="dk-input" /></label>}
            {profileItems.some(i => i.key === 'phone')  && <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>{t('checkPhone')}</span><input maxLength={LIMIT.phone} value={profileForm.phone}        onChange={e => setProfileForm(f => ({ ...f, phone:        e.target.value }))} placeholder="+36 70 …" type="tel"       className="dk-input" /></label>}
            {profileItems.some(i => i.key === 'bank')   && <>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>{t('checkBank')}</span><input maxLength={LIMIT.code} value={profileForm.bank_account} onChange={e => setProfileForm(f => ({ ...f, bank_account: e.target.value }))} placeholder="12345678-12345678-12345678" className="dk-input" /></label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>{t('labelBankName')}</span><input maxLength={LIMIT.code} value={profileForm.bank_name}    onChange={e => setProfileForm(f => ({ ...f, bank_name:    e.target.value }))} placeholder="OTP Bank"                  className="dk-input" /></label>
            </>}
          </div>
        )}

        {offerItems.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {profileItems.length > 0 && <div style={{ height: 1, background: '#EDEBE5' }} />}
            <span style={{ ...LBL, color: '#0E1116', fontSize: 12 }}>{t('missingClientTitle')}</span>
            {offerItems.some(i => i.key === 'client') && (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={LBL}>{t('checkClient')}</span>
                <select value={offerForm.client_id} onChange={e => setOfferForm(f => ({ ...f, client_id: e.target.value }))} className="dk-input" style={{ appearance: 'none' }}>
                  <option value="">– {t('noClient')} –</option>
                  {(canSetClient ? clients || [] : []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
            {offerItems.some(i => i.key === 'num') && <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>{t('checkOfferNum')}</span><input maxLength={LIMIT.code} value={offerForm.offer_number} onChange={e => setOfferForm(f => ({ ...f, offer_number: e.target.value }))} placeholder="2024/001" className="dk-input" /></label>}
            {offerItems.some(i => i.key === 'valid') && <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>{t('checkValidUntil')}</span><input type="date" value={offerForm.valid_until} onChange={e => setOfferForm(f => ({ ...f, valid_until: e.target.value }))} className="dk-input" /></label>}
            {offerItems.some(i => i.key === 'terms') && <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>{t('checkTerms')}</span><textarea maxLength={LIMIT.long} value={offerForm.offer_terms_text} onChange={e => setOfferForm(f => ({ ...f, offer_terms_text: e.target.value }))} placeholder="…" rows={3} className="dk-input" style={{ height: 'auto', padding: '12px 14px', resize: 'vertical' }} /></label>}
          </div>
        )}

        {error && <span style={{ fontSize: 13, fontWeight: 600, color: '#9B1C1C' }}>{error}</span>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4 }}>
          <button type="button" className="dk-btn dk-btn-l" onClick={handleSaveAndDownload} disabled={saving}>
            {saving ? t('generating') : t('warnSheetFill')}
          </button>
          <button type="button" className="dk-btn" onClick={onDownload} style={{ background: '#0f172a', color: '#fff' }}>
            {t('warnSheetSkip')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
