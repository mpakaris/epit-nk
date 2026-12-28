'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { planPrice } from '@/lib/prices';
import { useApp } from '@/context/AppContext';
import { useCollectives } from '@/hooks/useCollectives';
import { isEffectivePremium } from '@/lib/subscriptionLimits';
import Link from 'next/link';
import Modal, { ConfirmModal, AlertModal } from '@/components/Modal';
import PageSpinner from '@/components/PageSpinner';
import {
  Plus, Users, Trash2, Loader2,
  CheckCircle2, Zap, AlertCircle, AlertTriangle, Lock,
  RefreshCw,
} from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { CollectivePodCard } from './CollectivePodCard';
import { InvitationBanner } from './InvitationBanner';

// ── Helper: section heading inside pod ──────────────────────────────────────

// ── Member row (white inner card inside pod) ─────────────────────────────────

// ── Collective pod card ───────────────────────────────────────────────────────

// ── Invitation banner (pending join invitations at top of page) ───────────────

// ── Section label ─────────────────────────────────────────────────────────────

function SectionLabel({ label }) {
  return (
    <h2 style={{ margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: '#fff' }}>
      {label}
    </h2>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function KollektivakDesktop() {
  const t      = useTranslations('collectives');
  const locale = useLocale();
  const router = useRouter();
  const { currentUser, loading, dataReady } = useApp();
  const { collectives, myInvitations, transferRequests, premiumSubScheduledCancel, fetching, refresh, actions } = useCollectives();

  // ── Create modal ──────────────────────────────────────────────────────────
  const [createOpen,  setCreateOpen]  = useState(false);
  const [createName,  setCreateName]  = useState('');
  const [creating,    setCreating]    = useState(false);
  const [createError, setCreateError] = useState('');

  // ── Invite modal ──────────────────────────────────────────────────────────
  const [inviteCollective, setInviteCollective] = useState(null);
  const [inviteEmail,      setInviteEmail]      = useState('');
  const [inviting,         setInviting]         = useState(false);
  const [inviteError,      setInviteError]      = useState('');

  // ── Inline action state ───────────────────────────────────────────────────
  const [reInvitingId,         setReInvitingId]         = useState(null);
  const [retractingId,         setRetractingId]         = useState(null);
  const [blockingId,           setBlockingId]           = useState(null);
  const [respondingInvId,      setRespondingInvId]      = useState(null);
  const [respondingInvAction,  setRespondingInvAction]  = useState(null);
  const [respondingTransferId, setRespondingTransferId] = useState(null);

  // ── Global modals ─────────────────────────────────────────────────────────
  const [confirmModal,         setConfirmModal]         = useState(null);
  const [alertModal,           setAlertModal]           = useState(null);
  const [deleteModal,          setDeleteModal]          = useState(null);
  const [deleteInput,          setDeleteInput]          = useState('');
  const [deleteConfirming,     setDeleteConfirming]     = useState(false);
  const [deleteBlockedModal,   setDeleteBlockedModal]   = useState(null);
  const [transferChoiceModal,  setTransferChoiceModal]  = useState(null); // { collective } — frozen delete pre-step
  const [deleteTransferChoice, setDeleteTransferChoice] = useState(false);

  if (loading || !dataReady) return <PageSpinner />;

  const isPremium = isEffectivePremium(currentUser ?? {});
  const myCollectives = collectives.filter(c => c.my_role === 'owner');
  const memberOf      = collectives.filter(c => c.my_role !== 'owner');
  const hasPendingCollective = myCollectives.some(c => c.status === 'not_activated');

  const collectivesWithTransfers = myCollectives.map(c => ({
    ...c,
    _transferRequests: transferRequests.filter(r => r.collective_id === c.id),
  }));

  // ── Handlers ──────────────────────────────────────────────────────────────

  async function handleCreate(e) {
    e.preventDefault();
    if (!createName.trim()) return;
    setCreating(true);
    try {
      setCreateError('');
      const result = await actions.create(createName.trim());
      setCreating(false);
      if (!result.ok) {
        if (result.data?.code === 'PREMIUM_REQUIRED') { router.push('/elofizetes'); return; }
        if (result.data?.code === 'SUBSCRIPTION_CANCELLED') {
          setCreateOpen(false);
          setAlertModal({ variant: 'warning', title: t('cancelledGateTitle'), message: t('cancelledGateMsg') });
          return;
        }
        setCreateError(result.data?.error || t('createError'));
        return;
      }
      setCreateOpen(false);
      setCreateName('');
      setAlertModal({ variant: 'success', title: t('createSuccess'), message: t('renameSuccessMsg') });
    } finally {
      setCreating(false);
    }
  }

  async function handleInvite(e) {
    e.preventDefault();
    setInviting(true);
    try {
      setInviteError('');
      const result = await actions.invite(inviteCollective.id, inviteEmail.trim());
      setInviting(false);
      if (!result.ok) { setInviteError(result.data?.error || t('inviteErrorMsg')); return; }
      setInviteCollective(null);
      setInviteEmail('');
      setAlertModal({ variant: 'success', title: t('inviteSuccessTitle'), message: t('inviteSentMsg', { email: inviteEmail.trim() }) });
    } finally {
      setInviting(false);
    }
  }

  async function handleRespondInvitation(inv, action) {
    setRespondingInvId(inv.id);
    try {
      setRespondingInvAction(action);
      const result = await actions.respondInvitation(inv, action);
      setRespondingInvId(null);
      setRespondingInvAction(null);
      if (!result.ok) { setAlertModal({ message: result.data?.error || t('errorGeneric') }); return; }
      if (action === 'accept') setAlertModal({ variant: 'success', title: t('joinSuccess'), message: t('joinSuccessMsg', { name: inv.collective_name }) });
    } finally {
      setRespondingInvId(null);
    }
  }

  function handleRemoveMember(collective, member) {
    if (!member) return;
    const isSelf = member.user_id === currentUser?.id;
    setConfirmModal({
      message: isSelf
        ? t('leaveConfirmMsg', { collective: collective.name })
        : t('removeConfirmMsg', { member: member.display_name, collective: collective.name }),
      onConfirm: async () => {
        const result = await actions.manageMember(collective.id, member.user_id, 'remove');
        setConfirmModal(null);
        if (!result.ok) { setAlertModal({ message: result.data?.error }); return; }
        setAlertModal({ variant: 'success', title: isSelf ? t('leaveSuccess') : t('removeSuccess'), message: isSelf ? t('leaveSuccessMsg', { name: collective.name }) : t('removeSuccessMsg', { name: member.display_name }) });
      },
    });
  }

  async function handleBlockMember(collective, member, action) {
    setBlockingId(member.user_id);
    try {
      const result = await actions.manageMember(collective.id, member.user_id, action);
      setBlockingId(null);
      if (!result.ok) { setAlertModal({ message: result.data?.error }); return; }
      setAlertModal({ variant: 'success', title: action === 'block' ? t('blockSuccess') : t('unblockSuccess'), message: action === 'block' ? t('blockSuccessMsg', { name: member.display_name }) : t('unblockSuccessMsg', { name: member.display_name }) });
    } finally {
      setBlockingId(null);
    }
  }

  async function handleRetract(inv) {
    setRetractingId(inv.id);
    try {
      const result = await actions.retract(inv.id);
      setRetractingId(null);
      if (!result.ok) { setAlertModal({ message: result.data?.error }); return; }
      setAlertModal({ variant: 'success', title: t('retractSuccess'), message: t('retractSuccessMsg') });
    } finally {
      setRetractingId(null);
    }
  }

  async function handleReInvite(collectiveId, email) {
    setReInvitingId(email);
    try {
      const result = await actions.reInvite(collectiveId, email);
      setReInvitingId(null);
      if (!result.ok) { setAlertModal({ message: result.data?.error }); return; }
      setAlertModal({ variant: 'success', title: t('reInviteSuccess'), message: t('reInviteSentMsg', { email }) });
    } finally {
      setReInvitingId(null);
    }
  }

  async function handleRename(id, name) {
    const result = await actions.rename(id, name);
    if (!result.ok) setAlertModal({ message: result.data?.error || t('renameError') });
    else setAlertModal({ variant: 'success', title: t('renameSuccess'), message: t('renameSuccessMsg') });
  }

  function handleDelete(collective) {
    if (collective.is_inclusive) {
      setAlertModal({ variant: 'warning', title: t('cantDeleteInclusiveTitle'), message: t('cantDeleteInclusiveMsg') });
      return;
    }
    // Not-activated: simple confirm (no data, no subscription)
    if (collective.status === 'not_activated') {
      setConfirmModal({
        message: t('deleteNotActivatedConfirmBody', { name: collective.name }),
        onConfirm: async () => {
          const result = await actions.remove(collective.id);
          setConfirmModal(null);
          if (!result.ok) { setAlertModal({ message: result.data?.error }); return; }
          setAlertModal({ variant: 'success', title: t('deleteSuccess'), message: t('deleteSuccessMsg', { name: collective.name }) });
        },
      });
      return;
    }
    const sub = collective.subscription_status ?? 'active';
    if (sub === 'active' || sub === 'trialing' || sub === 'paused' || sub === 'past_due') {
      setDeleteBlockedModal({ name: collective.name });
      return;
    }
    // For frozen non-inclusive collectives: show transfer choice first
    if (collective.status === 'frozen' && !collective.is_inclusive) {
      setTransferChoiceModal({ collective });
      return;
    }
    setDeleteInput('');
    setDeleteModal(collective);
  }

  async function executeDelete() {
    if (!deleteModal) return;
    setDeleteConfirming(true);
    try {
      const result = await actions.remove(deleteModal.id, deleteTransferChoice);
      setDeleteConfirming(false);
      if (!result.ok) { setAlertModal({ message: result.data?.error }); return; }
      setDeleteModal(null);
      setAlertModal({ variant: 'success', title: t('deleteSuccess'), message: t('deleteSuccessMsg', { name: deleteModal.name }) });
    } finally {
      setDeleteConfirming(false);
    }
  }

  async function handleTransferResponse(req, action) {
    setRespondingTransferId(req.id);
    try {
      const result = await actions.respondTransfer(req, action);
      setRespondingTransferId(null);
      const docRoute = { project: '/projektek', quote: '/ajanlatok', survey: '/felmeres' };
      if (!result.ok) { setAlertModal({ message: result.data?.error || t('errorGeneric') }); return; }
      if (action === 'accept') {
        setAlertModal({ variant: 'success', title: t('transferAcceptedTitle'), message: t('transferAcceptedMsg', { name: req.document_title }), action: { href: `${docRoute[req.document_type] || ''}/${req.document_id}`, label: t('viewBtn') } });
      } else {
        setAlertModal({ variant: 'warning', title: t('transferRejectedTitle'), message: req.document_title });
      }
    } finally {
      setRespondingTransferId(null);
    }
  }

  const cardProps = {
    currentUser, t,
    onInvite:          c => { setInviteCollective(c); setInviteEmail(''); setInviteError(''); },
    onRename:          handleRename,
    onRemoveMember:    handleRemoveMember,
    onBlockMember:     handleBlockMember,
    onRetract:         handleRetract,
    onReInvite:        handleReInvite,
    onDelete:          handleDelete,
    // Accepting cannot be undone, so it asks first
    onTransferResponse: (req, action) => (action === 'accept'
      ? setConfirmModal({ title: t('transferAcceptConfirmTitle'), message: t('transferAcceptConfirmMsg', { name: req.document_title }), confirmLabel: t('transferAcceptConfirmBtn'), onConfirm: () => handleTransferResponse(req, action) })
      : handleTransferResponse(req, action)),
    reInvitingId, retractingId, blockingId, respondingTransferId,
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="dk-page dk-mod-collectives">
      <header className="dk-mh">
        <span className="dk-gl" aria-hidden="true" />
        <div style={{ flex: 1 }}>
          <span className="dk-kick">{t('kickerLabel')}</span>
          <h1 className="dk-h1">{t('pageTitle')}</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="dk-btn dk-btn-g" onClick={refresh} disabled={fetching} title={t('refresh')}>
            <RefreshCw size={15} style={fetching ? { animation: 'spin 1s linear infinite' } : {}} />
          </button>
          <button
            type="button"
            className="dk-btn dk-btn-w"
            onClick={() => { setCreateName(''); setCreateError(''); setCreateOpen(true); }}
            disabled={hasPendingCollective || premiumSubScheduledCancel}
            title={hasPendingCollective ? t('newCollectiveDisabledHasPending') : premiumSubScheduledCancel ? t('newCollectiveDisabledCancelled') : undefined}
            style={{ opacity: (hasPendingCollective || premiumSubScheduledCancel) ? 0.5 : 1, cursor: (hasPendingCollective || premiumSubScheduledCancel) ? 'default' : 'pointer' }}
          >
            <Plus size={15} /> {t('new')}
          </button>
        </div>
      </header>

      <div className="dk-body">
        {fetching && (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="dk-ws-spinner" />
          </div>
        )}

        {!fetching && (
          <>
            {/* Pending join invitations */}
            {myInvitations.length > 0 && (
              <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <SectionLabel label={t('pendingInvitations')} />
                {myInvitations.map(inv => (
                  <InvitationBanner
                    key={inv.id}
                    inv={inv}
                    responding={respondingInvId}
                    respondingAction={respondingInvAction}
                    onAccept={i => handleRespondInvitation(i, 'accept')}
                    onDecline={i => handleRespondInvitation(i, 'decline')}
                    t={t}
                  />
                ))}
              </div>
            )}

            {/* Basic locked placeholder — only when no inclusive collective exists yet */}
            {!isPremium && !collectivesWithTransfers.some(c => c.is_inclusive) && (
              <div style={{ marginBottom: 16 }}>
                <SectionLabel label={t('inclusiveCollective')} />
                <div className="dk-card" style={{ marginTop: 10, padding: '20px 24px', opacity: 0.85 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                    <div className="dk-ic" style={{ background: '#F0F0F2', flexShrink: 0 }}>
                      <Lock size={20} color="#8A8F98" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 16, color: '#8A8F98', marginBottom: 4 }}>{t('inclusiveCollective')}</div>
                      <div style={{ fontSize: 14, color: '#8A8F98', lineHeight: 1.5 }}>{t('inclusiveLockedText')}</div>
                    </div>
                  </div>
                  <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #EDEBE5', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: 13, color: '#8A8F98' }}>{t('premiumRequiredToUnlock')}</span>
                    <Link href="/elofizetes" className="dk-btn dk-btn-dark" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', height: 40, fontSize: 14 }}>
                      <Zap size={15} /> {t('premiumActivateBtn')}
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {/* My collectives (owner) */}
            {collectivesWithTransfers.length > 0 && (
              <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <SectionLabel label={t('createdByMe')} />
                {collectivesWithTransfers.map((c, i) => (
                  <CollectivePodCard key={c.id} collective={c} initialExpanded={i === 0} {...cardProps} />
                ))}
              </div>
            )}

            {/* Member of */}
            {memberOf.length > 0 && (
              <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <SectionLabel label={t('invitedTo')} />
                {memberOf.map((c, i) => (
                  <CollectivePodCard key={c.id} collective={{ ...c, _transferRequests: [] }} initialExpanded={i === 0} {...cardProps} />
                ))}
              </div>
            )}

            {/* Empty state */}
            {collectives.length === 0 && myInvitations.length === 0 && isPremium && (
              <div className="dk-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
                <Users size={44} color="#D1D5DB" style={{ margin: '0 auto 12px' }} />
                <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, color: '#0E1116', marginBottom: 6 }}>{t('emptyTitle')}</div>
                <div style={{ fontSize: 14, color: '#5A5F68', marginBottom: 20 }}>{t('emptyText')}</div>
                <button type="button" className="dk-btn dk-btn-dark" onClick={() => { setCreateName(''); setCreateError(''); setCreateOpen(true); }} style={{ height: 48, fontSize: 15 }}>
                  <Plus size={16} /> {t('new')}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Create modal ── */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title={!isPremium ? t('premiumGateTitle') : premiumSubScheduledCancel ? t('cancelledGateTitle') : t('createStep1Title')}>
        {!isPremium ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '12px 0 4px' }}>
              <div style={{ width: 64, height: 64, borderRadius: 22, background: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Zap size={30} color="#6F93FF" fill="#6F93FF" />
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: '#0E1116' }}>
                  {t('premiumGateTitle')}
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#6F93FF', marginTop: 4 }}>
                  {t('premiumGatePrice', { price: planPrice('premium', locale) })}
                </div>
              </div>
            </div>
            <div style={{ background: '#F5F5F7', borderRadius: 14, padding: '14px 16px', fontSize: 14, color: '#3A3F4A', lineHeight: 1.65 }}>
              {t('premiumGateText')}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Link href="/elofizetes" className="dk-btn dk-btn-dark" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none', height: 48, fontSize: 15 }} onClick={() => setCreateOpen(false)}>
                <Zap size={16} /> {t('premiumActivateBtn')}
              </Link>
              <button type="button" onClick={() => setCreateOpen(false)} style={{ background: 'none', border: 0, color: '#8A8F98', fontSize: 14, fontWeight: 600, cursor: 'pointer', padding: '4px 0' }}>
                {t('close')}
              </button>
            </div>
          </div>
        ) : premiumSubScheduledCancel ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ background: '#FFF8EC', border: '1px solid #F5C842', borderRadius: 14, padding: '14px 16px', fontSize: 14, color: '#7A4F00', lineHeight: 1.65 }}>
              {t('cancelledGateMsg')}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Link href="/elofizetes" className="dk-btn dk-btn-dark" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none', height: 48, fontSize: 15 }} onClick={() => setCreateOpen(false)}>
                {t('restorePremiumBtn')}
              </Link>
              <button type="button" onClick={() => setCreateOpen(false)} style={{ background: 'none', border: 0, color: '#8A8F98', fontSize: 14, fontWeight: 600, cursor: 'pointer', padding: '4px 0' }}>
                {t('close')}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {createError && (
              <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', padding: '10px 14px', borderRadius: 12, fontSize: 14, display: 'flex', gap: 8 }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /><span>{createError}</span>
              </div>
            )}
            <div>
              <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#0E1116', marginBottom: 6 }}>{t('collectiveName')}</label>
              <input maxLength={LIMIT.name}
                type="text"
                required
                autoFocus
                className="dk-input"
                value={createName}
                onChange={e => setCreateName(e.target.value)}
                placeholder="pl. Kovács és Társai"
                style={{ width: '100%', boxSizing: 'border-box', outline: 'none' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="dk-btn dk-btn-l" onClick={() => setCreateOpen(false)} style={{ height: 44, fontSize: 15 }}>{t('cancel')}</button>
              <button type="submit" className="dk-btn dk-btn-dark" disabled={!createName.trim() || creating} style={{ height: 44, fontSize: 15 }}>
                {creating ? <><Loader2 size={15} className="animate-spin" /> {t('creating')}</> : t('createBtn')}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ── Invite modal ── */}
      <Modal isOpen={!!inviteCollective} onClose={() => setInviteCollective(null)} title={t('inviteTitle')}>
        {inviteCollective && (
          <p style={{ fontSize: 14, color: '#5A5F68', marginBottom: 16, marginTop: 0 }}>
            <strong>{inviteCollective.name}</strong>
          </p>
        )}
        {inviteError && (
          <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', padding: '10px 14px', borderRadius: 12, fontSize: 14, display: 'flex', gap: 8, marginBottom: 12 }}>
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /><span>{inviteError}</span>
          </div>
        )}
        <form onSubmit={handleInvite} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#0E1116', marginBottom: 6 }}>{t('inviteEmail')}</label>
            <input maxLength={LIMIT.email}
              type="email"
              required
              autoFocus
              className="dk-input"
              value={inviteEmail}
              onChange={e => setInviteEmail(e.target.value)}
              placeholder="pelda@email.hu"
              style={{ width: '100%', boxSizing: 'border-box', outline: 'none' }}
            />
            <div style={{ fontSize: 13, color: '#8A8F98', marginTop: 6 }}>{t('inviteEmailHint')}</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="dk-btn dk-btn-l" onClick={() => setInviteCollective(null)} style={{ height: 44, fontSize: 15 }}>{t('cancel')}</button>
            <button type="submit" className="dk-btn dk-btn-dark" disabled={inviting} style={{ height: 44, fontSize: 15 }}>
              {inviting ? <><Loader2 size={15} className="animate-spin" /> {t('inviting')}</> : t('invite')}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Transfer choice modal (shown before type-to-delete for frozen collectives) ── */}
      <Modal isOpen={!!transferChoiceModal} onClose={() => setTransferChoiceModal(null)} title={t('deleteTransferTitle')}>
        {transferChoiceModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
              <strong>{transferChoiceModal.collective.name}</strong> — {t('deleteTransferBody')}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                onClick={() => { setDeleteTransferChoice(true); setTransferChoiceModal(null); setDeleteInput(''); setDeleteModal(transferChoiceModal.collective); }}
                style={{ padding: '14px 16px', border: '2px solid #14532D', borderRadius: 16, background: '#F0FDF4', cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'flex-start', gap: 12 }}
              >
                <CheckCircle2 size={18} color="#14532D" style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: '#14532D' }}>{t('deleteTransferYes')}</div>
                  <div style={{ fontSize: 12, color: '#166534', marginTop: 2 }}>{t('deleteTransferYesNote')}</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => { setDeleteTransferChoice(false); setTransferChoiceModal(null); setDeleteInput(''); setDeleteModal(transferChoiceModal.collective); }}
                style={{ padding: '14px 16px', border: '2px solid #B71C1C', borderRadius: 16, background: '#FFF5F5', cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'flex-start', gap: 12 }}
              >
                <Trash2 size={18} color="#B71C1C" style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: '#B71C1C' }}>{t('deleteTransferNo')}</div>
                  <div style={{ fontSize: 12, color: '#B71C1C', marginTop: 2 }}>{t('deleteTransferNoNote')}</div>
                </div>
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="dk-btn dk-btn-l" onClick={() => setTransferChoiceModal(null)} style={{ height: 44, fontSize: 15 }}>{t('cancel')}</button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Delete modal ── */}
      <Modal isOpen={!!deleteModal} onClose={() => !deleteConfirming && setDeleteModal(null)} title={t('deleteTitle')}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderRadius: 12, background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', marginBottom: 16 }}>
          <AlertTriangle size={18} color="var(--danger)" style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ fontSize: 14, color: 'var(--danger-text)', lineHeight: 1.5 }}>
            <strong>{t('deleteIrreversible')}</strong>
            <ul style={{ margin: '6px 0 0 16px', padding: 0 }}>
              <li>{t('deleteContentItem1')}</li>
              <li>{t('deleteContentItem2')}</li>
              <li>{t('deleteContentItem3')}</li>
              <li>{t('deleteContentItem4')}</li>
            </ul>
          </div>
        </div>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 8 }}>
          {t('deleteConfirmPrompt')} <strong>{deleteModal?.name}</strong>
        </p>
        <input maxLength={LIMIT.name}
          type="text"
          autoFocus
          className="dk-input"
          placeholder={deleteModal?.name}
          value={deleteInput}
          onChange={e => setDeleteInput(e.target.value)}
          disabled={deleteConfirming}
          style={{ width: '100%', boxSizing: 'border-box', outline: 'none', marginBottom: 16 }}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="dk-btn dk-btn-l" onClick={() => setDeleteModal(null)} disabled={deleteConfirming} style={{ height: 44, fontSize: 15 }}>
            {t('cancel')}
          </button>
          <button
            type="button"
            disabled={deleteInput !== deleteModal?.name || deleteConfirming}
            onClick={executeDelete}
            style={{ height: 44, padding: '0 20px', border: 0, borderRadius: 22, background: 'var(--danger)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, opacity: deleteInput !== deleteModal?.name || deleteConfirming ? 0.4 : 1 }}
          >
            {deleteConfirming ? <><Loader2 size={15} className="animate-spin" /> {t('deleting')}</> : <><Trash2 size={15} /> {t('deleteButton')}</>}
          </button>
        </div>
      </Modal>

      {/* ── Delete blocked: active subscription modal ─────────────────────── */}
      <Modal isOpen={!!deleteBlockedModal} onClose={() => setDeleteBlockedModal(null)} title={t('deleteTitle')}>
        {deleteBlockedModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderRadius: 14, background: '#FFF7ED', border: '1px solid #FED7AA' }}>
              <AlertTriangle size={18} color="#C2410C" style={{ flexShrink: 0, marginTop: 1 }} />
              <span style={{ fontSize: 14, color: '#7C2D12', lineHeight: 1.5 }}>
                {t('deleteBlockedActiveMsg', { name: deleteBlockedModal.name })}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="dk-btn dk-btn-l" onClick={() => setDeleteBlockedModal(null)} style={{ height: 44, fontSize: 15 }}>
                {t('cancel')}
              </button>
              <Link href="/elofizetes" className="dk-btn dk-btn-dark" onClick={() => setDeleteBlockedModal(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', height: 44, fontSize: 15 }}>
                {t('deleteBlockedManageBtn')}
              </Link>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={!!confirmModal}
        onClose={() => setConfirmModal(null)}
        onConfirm={() => confirmModal?.onConfirm()}
        title={confirmModal?.title ?? t('confirmation')}
        message={confirmModal?.message}
        confirmLabel={confirmModal?.confirmLabel}
      />
      <AlertModal
        isOpen={!!alertModal}
        onClose={() => setAlertModal(null)}
        message={alertModal?.message}
        variant={alertModal?.variant ?? 'error'}
        title={alertModal?.title}
        action={alertModal?.action}
      />
    </div>
  );
}
