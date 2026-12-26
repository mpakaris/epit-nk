'use client';

import { useState, useEffect, useRef } from 'react';
import { Loader2, Check, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Modal from '@/components/Modal';
import Sheet from '@/components/mobile/Sheet';
import useMobile from '@/hooks/useMobile';
import { LIMIT } from '@/lib/textLimits';

const LABEL = {
  display: 'block',
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.07em',
  textTransform: 'uppercase',
  color: '#5A5F68',
  marginBottom: 6,
};

export default function RoomModal({ isOpen, onClose, room, onSave, onDelete, canEdit = true }) {
  const t = useTranslations('projectDetail');
  const isMobile = useMobile();
  const [name,        setName]        = useState('');
  const [description, setDescription] = useState('');
  const [error,       setError]       = useState('');
  const [saveStatus,  setSaveStatus]  = useState('idle');

  const isEdit = !!room;

  const savedRef    = useRef(null);
  const timerRef    = useRef(null);
  const savedTimer  = useRef(null);
  const creatingRef = useRef(false);

  const snap = (n, d) => JSON.stringify({ n, d });

  useEffect(() => {
    if (isOpen) {
      setName(room?.name || '');
      setDescription(room?.description || '');
      setError(''); setSaveStatus('idle');
      creatingRef.current = false;
      savedRef.current = isEdit ? snap(room.name || '', room.description || '') : null;
    }
  }, [isOpen, room?.id]);

  const buildPayload = () => ({
    name: name.trim(),
    description: description.trim() || null,
  });

  useEffect(() => {
    if (!canEdit) return;
    if (isMobile) return;

    if (!isEdit) {
      if (!name.trim() || creatingRef.current) return;
      clearTimeout(timerRef.current);
      setSaveStatus('pending');
      timerRef.current = setTimeout(async () => {
        if (creatingRef.current) return;
        creatingRef.current = true;
        setSaveStatus('saving');
        try {
          await onSave(buildPayload());
          onClose();
        } catch (err) { setError(err.message || t('saveError')); setSaveStatus('idle'); creatingRef.current = false; }
      }, 800);
      return () => clearTimeout(timerRef.current);
    }

    if (savedRef.current === null) return;
    const current = snap(name, description);
    if (current === savedRef.current) return;
    if (!name.trim()) return;

    clearTimeout(timerRef.current);
    clearTimeout(savedTimer.current);
    setSaveStatus('pending');

    timerRef.current = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        await onSave(buildPayload());
        savedRef.current = current;
        setSaveStatus('saved');
        savedTimer.current = setTimeout(() => setSaveStatus('idle'), 2500);
      } catch (err) {
        setError(err.message || t('saveError'));
        setSaveStatus('idle');
      }
    }, 700);

    return () => { clearTimeout(timerRef.current); clearTimeout(savedTimer.current); };
  }, [name, description]);

  const handleClose = async () => {
    if (!isEdit && canEdit && name.trim() && !creatingRef.current) {
      clearTimeout(timerRef.current);
      creatingRef.current = true;
      try { await onSave(buildPayload()); } catch { /* swallow */ }
    }
    onClose();
  };

  const handleCancel = () => {
    clearTimeout(timerRef.current);
    onClose();
  };

  if (!isOpen) return null;

  const title = canEdit ? (isEdit ? t('roomEditTitle') : t('roomNewTitle')) : t('roomViewTitle');

  const FLD = { height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 10px 20px -16px rgba(14,17,22,0.4)', width: '100%', boxSizing: 'border-box', outline: 'none' };
  const LBL_M = { fontSize: 14, fontWeight: 700, color: '#0E1116', marginBottom: 4, display: 'block' };

  if (isMobile) {
    return (
      <Sheet
        isOpen={isOpen}
        onClose={handleCancel}
        footer={
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={handleCancel}
              style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              aria-label={t('closeBtn')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
            <button type="button" onClick={handleClose} disabled={!canEdit || !name.trim()}
              style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: canEdit && name.trim() ? '#1F2A3C' : '#B9B5AA', color: '#fff', fontSize: 16, fontWeight: 700, cursor: canEdit && name.trim() ? 'pointer' : 'default' }}>
              {isEdit ? t('roomSaveBtn') : t('roomCreateBtn')}
            </button>
          </div>
        }
      >
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116', lineHeight: 1.1, marginTop: 20 }}>{title}</span>
        {error && <div style={{ background: '#FEF2F2', color: '#B91C1C', borderRadius: 14, padding: '10px 14px', fontSize: 14, fontWeight: 600 }}>{error}</div>}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={LBL_M}>{t('roomNameLabel')}</span>
          <input maxLength={LIMIT.name} type="text" style={FLD} value={name} onChange={e => setName(e.target.value)} placeholder={t('roomNamePh')} disabled={!canEdit} autoFocus />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={LBL_M}>{t('roomDescLabel')}</span>
          <textarea maxLength={LIMIT.prompt} style={{ ...FLD, height: 86, padding: '12px 16px', resize: 'none' }} value={description} onChange={e => setDescription(e.target.value)} disabled={!canEdit} />
        </label>
      </Sheet>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={title}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {error && <div style={{ background: '#FEF2F2', color: '#B91C1C', borderRadius: 10, padding: '10px 14px', fontSize: 13, fontWeight: 600 }}>{error}</div>}
        <div>
          <label style={LABEL}>{t('roomNameLabel')}</label>
          <input maxLength={LIMIT.name} type="text" className="dk-input" value={name} onChange={e => setName(e.target.value)} placeholder={t('roomNamePh')} disabled={!canEdit} />
        </div>
        <div>
          <label style={LABEL}>{t('roomDescLabel')}</label>
          <textarea maxLength={LIMIT.prompt} rows={2} className="dk-input" value={description} onChange={e => setDescription(e.target.value)} disabled={!canEdit} style={{ height: 'auto', padding: '12px 14px', resize: 'none' }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, minHeight: 20, color: saveStatus === 'saved' ? '#16a34a' : '#5A5F68' }}>
            {canEdit && (saveStatus === 'pending' || saveStatus === 'saving')
              ? <><Loader2 size={12} className="animate-spin" /> {t('savingText')}</>
              : canEdit && saveStatus === 'saved'
                ? <><Check size={12} /> {t('savedText')}</>
                : null
            }
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {isEdit && canEdit && onDelete && (
              <button type="button" className="dk-btn" onClick={onDelete}
                style={{ height: 44, padding: '0 18px', background: '#FEF2F2', color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Trash2 size={15} /> {t('deleteLabel')}
              </button>
            )}
            <button type="button" className="dk-btn dk-btn-dark" onClick={handleClose}>
              {t('closeBtn')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
