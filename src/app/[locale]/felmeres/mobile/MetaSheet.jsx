'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import useClientRights from '@/hooks/useClientRights';
import ClientOwnerOnly from '@/components/ClientOwnerOnly';
import useJobClient from '@/hooks/useJobClient';
import ProjectClientField from '@/components/ProjectClientField';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';

export function MetaSheet({ survey, clients, onSave, onClose }) {
  const t = useTranslations('surveyDetail');
  const [title,    setTitle]    = useState(survey.title || '');
  const [date,     setDate]     = useState(survey.date || '');
  const [location, setLocation] = useState(survey.location || '');
  const [clientId, setClientId] = useState(survey.client_id || '');
  const jobClient = useJobClient(survey.job_id);
  const canSetClient = useClientRights(survey.collective_id);
  const [notes,    setNotes]    = useState(survey.notes || '');
  const [saving,   setSaving]   = useState(false);

  const FLD = { height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 10px 20px -16px rgba(14,17,22,0.4)', width: '100%', boxSizing: 'border-box' };

  const handleSave = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSave({ title: title.trim(), date: date || null, location: location.trim() || null, client_id: clientId || null, notes: notes.trim() || null });
      onClose();
    } catch {}
    setSaving(false);
  };

  return (
    <Sheet
      onClose={onClose}
      ariaLabel={t('metaDrawerTitle')}
      maxHeight="96svh"
      footer={
        <button type="button" onClick={handleSave} disabled={saving || !title.trim()} style={{ height: 60, border: 0, borderRadius: 30, background: '#0A7F72', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', opacity: saving || !title.trim() ? 0.6 : 1, width: '100%' }}>
          {saving ? 'Mentés…' : 'Mentés'}
        </button>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, color: '#0E1116' }}>{t('metaDrawerTitle')}</span>
        <button type="button" onClick={onClose} style={{ width: 48, height: 48, border: 0, borderRadius: 24, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }} aria-label="Bezárás">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('metaNameLabel')}</span>
        <input maxLength={LIMIT.name} style={FLD} value={title} onChange={e => setTitle(e.target.value)} placeholder={t('metaNamePlaceholder')} />
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('metaDateLabel')}</span>
          <input style={{ ...FLD, height: 52 }} type="date" value={date} onChange={e => setDate(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('metaClientLabel')}</span>
          {jobClient ? <ProjectClientField client={jobClient} style={{ ...FLD, height: 52 }} /> : !canSetClient ? <ClientOwnerOnly clientName={clients?.find(c => c.id === survey.client_id)?.name} /> : (
            <select style={{ ...FLD, height: 52, appearance: 'none' }} value={clientId} onChange={e => setClientId(e.target.value)}>
              <option value="">{t('metaNoClient')}</option>
              {(clients || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </label>
      </div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('metaLocationLabel')}</span>
        <input maxLength={LIMIT.address} style={FLD} value={location} onChange={e => setLocation(e.target.value)} placeholder={t('metaLocationPlaceholder')} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('metaNotesLabel')}</span>
        <textarea maxLength={LIMIT.long} style={{ ...FLD, height: 92, padding: '12px 16px', resize: 'none' }} value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('metaNotesPlaceholder')} />
      </label>
    </Sheet>
  );
}
