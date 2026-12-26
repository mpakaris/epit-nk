'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import useClientRights from '@/hooks/useClientRights';
import ClientOwnerOnly from '@/components/ClientOwnerOnly';
import useJobClient from '@/hooks/useJobClient';
import ProjectClientField from '@/components/ProjectClientField';
import Modal from '@/components/Modal';
import NewClientModal from '@/components/NewClientModal';
import { useReadOnlyUpgrade } from '@/hooks/useReadOnlyUpgrade';
import { Loader2, AlertCircle } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';

// ── MetaDrawer — edit survey-level title, date, client etc. ───────────────────
export function MetaDrawer({ survey, clients: clientsProp, isOpen, onClose, onSave }) {
  const { handleError } = useReadOnlyUpgrade();
  const t  = useTranslations('surveyDetail');
  const tc = useTranslations('common');
  const [title, setTitle] = useState(''); const [date, setDate] = useState('');
  const [location, setLocation] = useState(''); const [notes, setNotes] = useState('');
  const [clientId, setClientId] = useState('');
  const jobClient = useJobClient(survey?.job_id);
  const canSetClient = useClientRights(survey?.collective_id);
  const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const [localClients, setLocalClients] = useState(clientsProp || []);
  const [newClientOpen, setNewClientOpen] = useState(false);

  useEffect(() => { setLocalClients(clientsProp || []); }, [clientsProp]);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(survey.title || ''); setDate(survey.date || '');
    setLocation(survey.location || ''); setNotes(survey.notes || '');
    setClientId(survey.client_id || ''); setError(''); setSaving(false);
  }, [isOpen, survey]);

  const handleSave = async () => {
    if (!title.trim()) { setError(t('metaNameRequired')); return; }
    setSaving(true); setError('');
    try { await onSave({ title: title.trim(), date: date || null, location: location.trim(), notes: notes.trim(), client_id: clientId || null }); onClose(); }
    catch (err) { if (handleError(err)) return; setError(err.message || t('metaSaveError')); setSaving(false); }
  };

  const lbl = { fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070', display: 'block', marginBottom: 6 };
  const inputSt = { background: '#F4F5F8', boxShadow: 'none' };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('metaDrawerTitle')} maxWidth="560px">
      {error && (
        <div style={{ background: '#FDECEC', border: '1px solid #FBBABA', color: '#B71C1C', padding: '10px 14px', borderRadius: 14, fontSize: 13, fontWeight: 600, display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16 }}>
          <AlertCircle size={14} style={{ flexShrink: 0 }} /><span>{error}</span>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Title */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={lbl}>{t('metaNameLabel')}</span>
          <input maxLength={LIMIT.name} type="text" className="dk-input" autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder={t('metaNamePlaceholder')} style={inputSt} />
        </label>

        {/* Date + Location */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={lbl}>{t('metaDateLabel')}</span>
            <input type="date" className="dk-input" value={date} onChange={e => setDate(e.target.value)} style={inputSt} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={lbl}>{t('metaLocationLabel')}</span>
            <input maxLength={LIMIT.address} type="text" className="dk-input" value={location} onChange={e => setLocation(e.target.value)} placeholder={t('metaLocationPlaceholder')} style={inputSt} />
          </label>
        </div>

        {/* Client */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={lbl}>{t('metaClientLabel')}</span>
          {jobClient ? <ProjectClientField client={jobClient} className="dk-input" style={inputSt} /> : !canSetClient ? <ClientOwnerOnly clientName={localClients.find(c => c.id === clientId)?.name} /> : (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select className="dk-input" value={clientId} onChange={e => setClientId(e.target.value)} style={{ ...inputSt, flex: 1 }}>
              <option value="">{t('metaNoClient')}</option>
              {localClients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button
              type="button"
              onClick={() => setNewClientOpen(true)}
              title="Új ügyfél"
              style={{ width: 46, height: 46, borderRadius: 23, border: 0, background: '#1E3A8A', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, fontSize: 24, lineHeight: 1 }}
            >
              +
            </button>
          </div>
          )}
        </div>

        {/* Notes */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={lbl}>{t('metaNotesLabel')}</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#9AA1AD', background: '#F4F5F8', borderRadius: 8, padding: '3px 8px' }}>
              🎙 Coming soon
            </span>
          </div>
          <textarea maxLength={LIMIT.long} rows={4} className="dk-input" value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('metaNotesPlaceholder')} style={{ ...inputSt, padding: '12px 14px', resize: 'vertical' }} />
        </div>

        {/* Buttons */}
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button type="button" className="dk-btn dk-btn-l" onClick={onClose} disabled={saving} style={{ flex: 1, justifyContent: 'center' }}>{tc('cancel')}</button>
          <button type="button" className="dk-btn dk-btn-dark" onClick={handleSave} disabled={saving} style={{ flex: 1, justifyContent: 'center', opacity: saving ? 0.6 : 1 }}>
            {saving ? <><Loader2 size={15} className="animate-spin" aria-hidden="true" />{tc('saving')}</> : tc('save')}
          </button>
        </div>
      </div>

      <NewClientModal
        isOpen={newClientOpen}
        onClose={() => setNewClientOpen(false)}
        onCreated={(client) => {
          setLocalClients(prev => [...prev, client]);
          setClientId(client.id);
          setNewClientOpen(false);
        }}
      />
    </Modal>
  );
}
