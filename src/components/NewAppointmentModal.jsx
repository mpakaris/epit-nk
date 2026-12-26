'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import useClientRights from '@/hooks/useClientRights';
import ClientOwnerOnly from '@/components/ClientOwnerOnly';
import { useTranslations } from 'next-intl';
import { AlertModal } from '@/components/Modal';
import Sheet from '@/components/mobile/Sheet';
import QuickClientSheet from '@/app/[locale]/ajanlatok/mobile/QuickClientSheet';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';
import { Ruler, FileText, FolderKanban, CalendarDays, Plus, Loader2 } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

function todayStr() {
  return new Date().toISOString().split('T')[0];
}

const INPUT = {
  width: '100%', boxSizing: 'border-box', height: 52,
  border: 0, borderRadius: 14,
  background: '#fff', padding: '0 14px', fontSize: 15,
  fontWeight: 500, color: 'var(--text-primary)',
  boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 8px 16px -10px rgba(14,17,22,0.4)',
  outline: 0, WebkitAppearance: 'none', appearance: 'none',
  fontFamily: 'inherit',
};

export default function NewAppointmentModal({ isOpen, onClose, defaultDate }) {
  const { clients, createClient, activeCollectiveId } = useApp();
  const canSetClient = useClientRights(activeCollectiveId);
  const t = useTranslations('calendar');
  const { allowed: canCreate, upgradeTarget } = useFeatureGate('document_create');
  const { allowed: canUseCalendar } = useFeatureGate('calendar');
  const canCreateRef = useRef(canCreate);
  canCreateRef.current = canCreate;

  const LINK_TYPES = [
    { id: null,       label: t('linkNone'),    icon: null          },
    { id: 'felmeres', label: t('linkSurvey'),  icon: Ruler,        color: '#0A7F72' },
    { id: 'ajanlat',  label: t('linkQuote'),   icon: FileText,     color: '#6D3FD1' },
    { id: 'projekt',  label: t('linkProject'), icon: FolderKanban, color: '#263248' },
  ];

  const [title,         setTitle]         = useState('');
  const [date,          setDate]          = useState(defaultDate || todayStr());
  const [time,          setTime]          = useState('09:00');
  const [clientId,      setClientId]      = useState('');
  const [linkType,      setLinkType]      = useState('felmeres');
  const [saving,        setSaving]        = useState(false);
  const [alert,         setAlert]         = useState(null);
  const [successMsg,    setSuccessMsg]    = useState('');
  const [showNewClient, setShowNewClient] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTitle('');
      setDate(defaultDate || todayStr());
      setTime('09:00');
      setClientId('');
      setLinkType(canCreateRef.current ? 'felmeres' : null);
      setSaving(false);
      setSuccessMsg('');
      setShowNewClient(false);
    }
  }, [isOpen, defaultDate]);

  async function handleSave() {
    if (!title.trim()) { setAlert(t('titleRequired')); return; }
    setSaving(true);

    try {
      const res = await apiFetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, date, time: time || null, client_id: clientId || null, link_type: linkType }),
      });

      if (!res.ok) {
        const { error } = await res.json().catch(() => ({}));
        setAlert(error || t('genericError'));
        setSaving(false);
        return;
      }

      const { linkedDoc, linkedType } = await res.json();
      setSaving(false);

      if (linkedDoc && linkedType) {
        const typeLabel = linkedType === 'felmeres' ? t('linkSurvey') : linkedType === 'ajanlat' ? t('linkQuote') : t('linkProject');
        setSuccessMsg(t('docCreatedMsg', { typeLabel, docName: linkedDoc.title || linkedDoc.name }));
      } else {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  if (!canUseCalendar) return <UpgradePrompt target="basic" isOpen={isOpen} onClose={onClose} />;

  if (successMsg) {
    return (
      <Sheet
        isOpen={isOpen}
        onClose={onClose}
        ariaLabel={t('appointmentSaved')}
        title={t('appointmentSaved')}
        footer={
          <button
            onClick={onClose}
            style={{ height: 60, borderRadius: 30, border: 0, background: 'var(--m-ink, #0E1116)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', width: '100%' }}
          >
            {t('close')}
          </button>
        }
      >
        <div style={{ textAlign: 'center', padding: '8px 0 4px' }}>
          <div style={{
            width: 52, height: 52, borderRadius: '50%',
            background: 'var(--success-bg)', display: 'flex', alignItems: 'center',
            justifyContent: 'center', margin: '0 auto 16px',
          }}>
            <CalendarDays size={24} color="var(--success-text)" />
          </div>
          <p style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--m-ink, #0E1116)', marginBottom: 6 }}>
            {t('appointmentRecorded')}
          </p>
          <p style={{ fontSize: '0.85rem', color: 'var(--m-ink-2, #5A6070)', lineHeight: 1.5 }}>
            {successMsg}
          </p>
        </div>
      </Sheet>
    );
  }

  return (
    <>
      <Sheet
        isOpen={isOpen}
        onClose={onClose}
        ariaLabel={t('newAppointment')}
        title={t('newAppointment')}
        footer={
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              height: 60, borderRadius: 30, border: 0,
              background: saving ? '#9CA3AF' : 'var(--m-ink, #0E1116)',
              color: '#fff', fontSize: 16, fontWeight: 700,
              cursor: saving ? 'default' : 'pointer', width: '100%',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
          >
            {saving && <Loader2 size={16} className="animate-spin" />}
            {saving ? t('saving') : t('save')}
          </button>
        }
      >
        {/* Title */}
        <div>
          <label className="form-label">{t('titleLabel')}</label>
          <input maxLength={LIMIT.name}
            autoFocus
            style={INPUT}
            placeholder={t('titlePlaceholder')}
            value={title}
            onChange={e => setTitle(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !showNewClient && handleSave()}
          />
        </div>

        {/* Date + Time */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <label className="form-label">{t('dateLabel')}</label>
            <input type="date" style={INPUT} value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div>
            <label className="form-label">{t('timeLabel')}</label>
            <input type="time" style={INPUT} value={time} onChange={e => setTime(e.target.value)} />
          </div>
        </div>

        {/* Client */}
        <div>
          <label className="form-label">{t('clientLabel')}</label>
          {canSetClient ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select style={{ ...INPUT, flex: 1, paddingRight: 36 }} value={clientId} onChange={e => setClientId(e.target.value)}>
              <option value="">{t('noClientOption')}</option>
              {(clients || []).map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowNewClient(true)}
              aria-label={t('newClientBtn')}
              style={{ flexShrink: 0, width: 52, height: 52, border: 0, borderRadius: 26, background: 'var(--m-ink, #0E1116)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <Plus size={22} strokeWidth={2.5} />
            </button>
          </div>
          ) : <ClientOwnerOnly />}
        </div>

        {/* Link type */}
        <div>
          <label className="form-label">{t('createDocumentLabel')}</label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            {LINK_TYPES.map(({ id, label, icon: Icon, color }) => {
              const active = linkType === id;
              const locked = !canCreate && id !== null;
              return (
                <button
                  key={String(id)}
                  type="button"
                  onClick={() => !locked && setLinkType(id)}
                  disabled={locked}
                  style={{
                    padding: '8px 4px', borderRadius: 14,
                    border: active ? `2px solid ${color || '#0E1116'}` : '2px solid rgba(14,17,22,0.1)',
                    background: active ? (color ? `${color}18` : 'rgba(14,17,22,0.06)') : '#fff',
                    cursor: locked ? 'not-allowed' : 'pointer',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                    opacity: locked ? 0.38 : 1,
                  }}
                >
                  {Icon
                    ? <Icon size={16} color={active ? color : locked ? '#9CA3AF' : color} />
                    : <CalendarDays size={16} color={active ? '#0E1116' : '#9CA3AF'} />
                  }
                  <span style={{ fontSize: 11, fontWeight: 700, color: active ? (color || '#0E1116') : locked ? '#9CA3AF' : color }}>
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
          {!canCreate && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
              <UpgradePrompt target={upgradeTarget || 'premium'} variant="inline" />
            </div>
          )}
        </div>
      </Sheet>

      {/* QuickClientSheet — stacks above this sheet */}
      {showNewClient && isOpen && (
        <QuickClientSheet
          zIndex={300}
          createClient={createClient}
          onCreated={client => { setClientId(client.id); setShowNewClient(false); }}
          onBack={() => setShowNewClient(false)}
          onClose={() => setShowNewClient(false)}
        />
      )}

      <AlertModal
        isOpen={!!alert}
        onClose={() => setAlert(null)}
        title={t('errorTitle')}
        message={alert}
      />
    </>
  );
}
