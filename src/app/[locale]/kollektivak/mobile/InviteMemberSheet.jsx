'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { AlertCircle, Loader2 } from 'lucide-react';
import Sheet from '@/components/mobile/Sheet';
import { LIMIT } from '@/lib/textLimits';

/** Invite by e-mail. Open while a collective is passed. */
export default function InviteMemberSheet({ collective, onClose, onInvite, onSent }) {
  const t = useTranslations('collectives');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');

  // Each opening starts with an empty form.
  const [openFor, setOpenFor] = useState(collective);
  if (collective !== openFor) {
    setOpenFor(collective);
    if (collective) { setInviteEmail(''); setInviteError(''); }
  }

  async function handleInvite(e) {
    e.preventDefault();
    setInviting(true); setInviteError('');
    const result = await onInvite(collective.id, inviteEmail.trim()).finally(() => setInviting(false));
    if (!result.ok) { setInviteError(result.data?.error || t('inviteErrorMsg')); return; }
    onClose(); setInviteEmail('');
    onSent(inviteEmail.trim());
  }

  return (
      <Sheet isOpen={!!collective} onClose={onClose} footer={
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={onClose} disabled={inviting} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: inviting ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: inviting ? 0.4 : 1 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
          <button type="submit" form="invite-member" disabled={!inviteEmail.trim() || inviting} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, cursor: (!inviteEmail.trim() || inviting) ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: (!inviteEmail.trim() || inviting) ? 0.4 : 1 }}>
            {inviting ? <><Loader2 size={18} className="animate-spin" /> {t('inviting')}</> : t('invite')}
          </button>
        </div>
      }>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 25, fontWeight: 700, color: '#0E1116', lineHeight: 1.1 }}>{t('inviteTitle')}</span>
        {collective && <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68' }}>{collective.name}</span>}
        {inviteError && (
          <div style={{ background: '#FDECEC', borderRadius: 14, padding: '10px 14px', fontSize: 14, color: '#B71C1C', display: 'flex', gap: 8 }}>
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /><span>{inviteError}</span>
          </div>
        )}
        <form id="invite-member" onSubmit={handleInvite} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{t('inviteEmail')}</span>
            <input maxLength={LIMIT.email} type="email" required autoFocus value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} placeholder="pelda@email.hu"
              style={{ height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 10px 20px -16px rgba(14,17,22,0.4)', width: '100%', boxSizing: 'border-box', outline: 'none' }}
            />
            <span style={{ fontSize: 13, color: '#8A8F98', paddingLeft: 4 }}>{t('inviteEmailHint')}</span>
          </label>
        </form>
      </Sheet>
  );
}
