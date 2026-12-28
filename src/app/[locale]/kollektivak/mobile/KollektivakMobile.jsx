'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { useCollectives } from '@/hooks/useCollectives';
import { isEffectivePremium } from '@/lib/subscriptionLimits';
import { podColor } from '@/lib/podColor';
import Modal, { ConfirmModal, AlertModal } from '@/components/Modal';
import PodList from '@/components/mobile/pods/PodList';
import PageHeader from '@/components/mobile/pods/PageHeader';
import Dock from '@/components/mobile/pods/Dock';
import { MenuSheet, NotifSheet } from '@/components/mobile/pods/Sheets';
import PageSpinner from '@/components/PageSpinner';
import Sheet from '@/components/mobile/Sheet';
import { Users, Trash2, Loader2, Plus, Lock, Zap, ArrowUpRight, AlertTriangle, } from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';
import { LIFECYCLE_BADGE } from './collectiveLabels';
import { SheetRow, CollectiveBody } from './CollectiveBody';
import { InvitationCard } from './InvitationCard';
import CreateCollectiveSheets from './CreateCollectiveSheets';
import InviteMemberSheet from './InviteMemberSheet';

// ── Main component ────────────────────────────────────────────────────────────
export default function KollektivakMobile() {
  const t      = useTranslations('collectives');
  const tPods  = useTranslations('mobilePods');
  const router = useRouter();
  const { currentUser, loading, dataReady, logout, activeCollectiveId, setActiveContext } = useApp();
  const { collectives, myInvitations, transferRequests, premiumSubScheduledCancel, fetching, actions } = useCollectives();

  const [activeId, setActiveId] = useState(null);
  const [sheet,    setSheet]    = useState(null); // 'menu' | 'notifications'

  // Auto-open the first collective once data has loaded.
  // The ref prevents re-opening after the user manually closes it.
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (!autoOpenedRef.current && collectives.length > 0) {
      autoOpenedRef.current = true;
      setActiveId(collectives[0].id);
    }
  }, [collectives]);

  const [notifList,   setNotifList]   = useState([]);
  const [notifUnread, setNotifUnread] = useState(0);

  const [createOpen,         setCreateOpen]         = useState(false);

  const [inviteCollective, setInviteCollective] = useState(null);

  const [confirmModal,       setConfirmModal]       = useState(null);
  const [alertModal,         setAlertModal]         = useState(null);
  const [deleteModal,        setDeleteModal]        = useState(null);
  const [deleteInput,        setDeleteInput]        = useState('');
  const [deleteConfirming,   setDeleteConfirming]   = useState(false);
  const [deleteBlockedModal, setDeleteBlockedModal] = useState(null);

  const [colMenuId,            setColMenuId]            = useState(null); // collective id for context menu sheet

  const [reInvitingId,         setReInvitingId]         = useState(null);
  const [retractingId,         setRetractingId]         = useState(null);
  const [blockingId,           setBlockingId]           = useState(null);
  const [respondingInvId,      setRespondingInvId]      = useState(null);
  const [respondingInvAction,  setRespondingInvAction]  = useState(null);
  const [respondingTransferId, setRespondingTransferId] = useState(null);

  const isInitialLoad = fetching && collectives.length === 0 && myInvitations.length === 0;
  if (loading || !dataReady || isInitialLoad) return <PageSpinner />;

  const isPremium = isEffectivePremium(currentUser ?? {});
  const canCreateCollective = isPremium && !premiumSubScheduledCancel;

  // Build PodList workspace objects — inclusive collective always first within each group
  const sortedCollectives = [...collectives].sort((a, b) => (b.is_inclusive ? 1 : 0) - (a.is_inclusive ? 1 : 0));
  const ownedCollectives  = sortedCollectives.filter(c => c.my_role === 'owner');
  const memberCollectives = sortedCollectives.filter(c => c.my_role !== 'owner');

  const makePod = c => {
    const active  = (c.members || []).filter(m => m.status === 'active');
    const pending = (c.pending_invitations || []).length;
    const trs     = transferRequests.filter(r => r.collective_id === c.id);
    const badge   = LIFECYCLE_BADGE[c.status] || LIFECYCLE_BADGE.active;
    const isOwner = c.my_role === 'owner';
    return {
      id:        c.id,
      isPersonal: false,
      _colorSlot: c.color_slot,
      name:      c.name,
      sub:       `${c.status !== 'active' ? badge.label + ' · ' : ''}${active.length} tag · ${isOwner ? t('owner') : t(c.my_role)}`,
      count:     active.length + pending,
      members:   active,
      _collective: { ...c, _transferRequests: trs },
      stripRight: isOwner ? (
        <button
          type="button"
          onClick={() => setColMenuId(c.id)}
          aria-label="Műveletek"
          style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: 'rgba(255,255,255,0.18)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M5 12h.01M12 12h.01M19 12h.01" />
          </svg>
        </button>
      ) : null,
    };
  };

  const ownedPods  = ownedCollectives.map(makePod);
  const memberPods = memberCollectives.map(makePod);
  const collectivePods = [...ownedPods, ...memberPods]; // kept for Dock colour lookup

  // ── Handlers ────────────────────────────────────────────────────────────────

  async function handleRespondInvitation(inv, action) {
    setRespondingInvId(inv.id); setRespondingInvAction(action);
    const result = await actions.respondInvitation(inv, action);
    setRespondingInvId(null); setRespondingInvAction(null);
    if (!result.ok) { setAlertModal({ message: result.data?.error || t('errorGeneric') }); return; }
    if (action === 'accept') setAlertModal({ variant: 'success', title: t('joinSuccess'), message: t('joinSuccessMsg', { name: inv.collective_name }) });
  }

  function handleRemoveMember(collective, member) {
    if (!member) return;
    const isSelf = member.user_id === currentUser?.id;
    setConfirmModal({
      message: isSelf ? t('leaveConfirmMsg', { collective: collective.name }) : t('removeConfirmMsg', { member: member.display_name, collective: collective.name }),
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
    const result = await actions.manageMember(collective.id, member.user_id, action);
    setBlockingId(null);
    if (!result.ok) { setAlertModal({ message: result.data?.error }); return; }
    setAlertModal({ variant: 'success', title: action === 'block' ? t('blockSuccess') : t('unblockSuccess'), message: action === 'block' ? t('blockSuccessMsg', { name: member.display_name }) : t('unblockSuccessMsg', { name: member.display_name }) });
  }

  async function handleRetract(inv) {
    setRetractingId(inv.id);
    const result = await actions.retract(inv.id);
    setRetractingId(null);
    if (!result.ok) { setAlertModal({ message: result.data?.error }); return; }
    setAlertModal({ variant: 'success', title: t('retractSuccess'), message: t('retractSuccessMsg') });
  }

  async function handleReInvite(collectiveId, email) {
    setReInvitingId(email);
    const result = await actions.reInvite(collectiveId, email);
    setReInvitingId(null);
    if (!result.ok) { setAlertModal({ message: result.data?.error }); return; }
    setAlertModal({ variant: 'success', title: t('reInviteSuccess'), message: t('reInviteSentMsg', { email }) });
  }

  function handleDelete(collective) {
    if (collective.is_inclusive) { setAlertModal({ variant: 'warning', title: t('cantDeleteInclusiveTitle'), message: t('cantDeleteInclusiveMsg') }); return; }
    if (collective.status !== 'not_activated') {
      const sub = collective.subscription_status;
      if (sub === 'active' || sub === 'trialing' || sub === 'paused' || sub === 'past_due') { setDeleteBlockedModal({ name: collective.name }); return; }
    }
    setDeleteInput(''); setDeleteModal(collective);
  }

  async function executeDelete() {
    if (!deleteModal) return;
    const deletedId = deleteModal.id;
    setDeleteConfirming(true);
    const result = await actions.remove(deletedId);
    setDeleteConfirming(false);
    if (!result.ok) { setAlertModal({ message: result.data?.error }); return; }
    setDeleteModal(null);
    if (activeCollectiveId === deletedId) setActiveContext(null);
  }

  async function handleTransferResponse(req, action) {
    setRespondingTransferId(req.id);
    const result = await actions.respondTransfer(req, action);
    setRespondingTransferId(null);
    const docRoute = { project: '/projektek', quote: '/ajanlatok', survey: '/felmeres' };
    if (!result.ok) { setAlertModal({ message: result.data?.error || t('errorGeneric') }); return; }
    if (action === 'accept') setAlertModal({ variant: 'success', title: t('transferAcceptedTitle'), message: t('transferAcceptedMsg', { name: req.document_title }), action: { href: `${docRoute[req.document_type] || ''}/${req.document_id}`, label: t('viewBtn') } });
    else setAlertModal({ variant: 'warning', title: t('transferRejectedTitle'), message: req.document_title });
  }

  const bodyProps = {
    currentUser, t,
    onRemoveMember: handleRemoveMember,
    onBlockMember:  handleBlockMember,
    onRetract:      handleRetract,
    onReInvite:     handleReInvite,
    // Accepting cannot be undone, so it asks first
    onTransferResponse: (req, action) => (action === 'accept'
      ? setConfirmModal({ title: t('transferAcceptConfirmTitle'), message: t('transferAcceptConfirmMsg', { name: req.document_title }), confirmLabel: t('transferAcceptConfirmBtn'), onConfirm: () => handleTransferResponse(req, action) })
      : handleTransferResponse(req, action)),
    blockingId, reInvitingId, retractingId, respondingTransferId,
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="pod-screen m-screen-1">
      <PageHeader
        onNotifications={() => setSheet('notifications')}
        onMenu={() => setSheet('menu')}
        notifCount={notifUnread}
      />
      <div style={{ padding: 'calc(env(safe-area-inset-top) + 66px) 16px 100px', display: 'flex', flexDirection: 'column', gap: 10 }}>

        {/* Pending invitations */}
        {myInvitations.length > 0 && (
          <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--m-ink-2)', paddingLeft: 2 }}>{t('pendingInvitations')}</div>
            {myInvitations.map(inv => (
              <InvitationCard key={inv.id} inv={inv} responding={respondingInvId} respondingAction={respondingInvAction} onAccept={i => handleRespondInvitation(i, 'accept')} onDecline={i => handleRespondInvitation(i, 'decline')} t={t} />
            ))}
          </div>
        )}

        {/* Premium locked — only when no inclusive collective exists yet */}
        {!isPremium && !collectives.some(c => c.is_inclusive) && (
          <div style={{ background: '#fff', borderRadius: 22, padding: '16px', boxShadow: '0 2px 12px rgba(0,0,0,0.08)', marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 44, height: 44, borderRadius: 15, flexShrink: 0, background: '#F1F1F3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Lock size={22} color="#8A8F98" />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#8A8F98' }}>{t('inclusiveCollective')}</div>
                <div style={{ fontSize: 13, color: '#8A8F98' }}>{t('inclusiveLockedText')}</div>
              </div>
            </div>
            <Link href="/elofizetes" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 26, background: '#0E1116', color: '#fff', fontSize: 15, fontWeight: 700, textDecoration: 'none' }}>
              <Zap size={18} /> {t('premiumActivateBtn')}
            </Link>
          </div>
        )}

        {/* Pod list — split into Owner and Member sections */}
        {collectivePods.length > 0 ? (() => {
          const hasBoth = ownedPods.length > 0 && memberPods.length > 0;
          const renderBody = (ws, colors) => (
            <CollectiveBody
              collective={ws._collective}
              transfers={ws._collective._transferRequests}
              colors={colors}
              onInvite={() => setInviteCollective(ws._collective)}
              onDelete={() => handleDelete(ws._collective)}
              {...bodyProps}
            />
          );
          const onActivate = id => setActiveId(prev => prev === id ? null : id);

          if (!hasBoth) {
            // Single section — use PodList normally (shows back button + title)
            return (
              <PodList
                workspaces={collectivePods}
                activeId={activeId}
                onActivate={onActivate}
                moduleLabel={t('pageTitle')}
                onBack={() => router.back()}
                renderBody={renderBody}
              />
            );
          }

          // Both sections — render page heading once, then two labeled groups
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Page heading */}
              <button onClick={() => router.back()} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 0, padding: '0 0 4px 2px', cursor: 'pointer', textAlign: 'left' }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--m-ink)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
                <h1 style={{ margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1, color: 'var(--m-ink)' }}>{t('pageTitle')}</h1>
              </button>

              {/* Owned collectives */}
              <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--m-ink-2)', paddingLeft: 2 }}>{t('createdByMe')}</div>
              <PodList workspaces={ownedPods} activeId={activeId} onActivate={onActivate} moduleLabel="" onBack={null} renderBody={renderBody} showHeader={false} />

              {/* Member collectives */}
              <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--m-ink-2)', paddingLeft: 2, marginTop: 6 }}>{t('invitedTo')}</div>
              <PodList workspaces={memberPods} activeId={activeId} onActivate={onActivate} moduleLabel="" onBack={null} renderBody={renderBody} showHeader={false} />
            </div>
          );
        })() : isPremium && myInvitations.length === 0 && (
          <div>
            <button onClick={() => router.back()} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 0, padding: '0 0 20px 2px', cursor: 'pointer' }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--m-ink)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6"/></svg>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--m-ink)' }}>{t('pageTitle')}</span>
            </button>
            <div style={{ background: '#fff', borderRadius: 22, padding: '32px 16px', textAlign: 'center', boxShadow: '0 2px 12px rgba(0,0,0,0.06)' }}>
              <Users size={44} color="#D1D5DB" style={{ margin: '0 auto 12px' }} />
              <div style={{ fontSize: 18, fontWeight: 700, color: '#0E1116', marginBottom: 6 }}>{t('emptyTitle')}</div>
              <div style={{ fontSize: 14, color: '#5A5F68', marginBottom: 20 }}>{t('emptyText')}</div>
              <button type="button" onClick={() => { setCreateOpen(true); }} style={{ height: 52, padding: '0 28px', border: 0, borderRadius: 26, background: '#0E1116', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Plus size={18} /> {t('new')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Dock */}
      <Dock
        onCreatePress={() => { setCreateOpen(true); }}
        activePodColor={activeId ? podColor(collectivePods.find(w => w.id === activeId)?._colorSlot ?? activeId) : { plusBg: '#0E1116', plusFg: '#FFFFFF' }}
        activePodName={collectivePods.find(w => w.id === activeId)?.name}
      />

      {/* ── Menu / notifications sheets ── */}
      {sheet === 'menu' && (
        <MenuSheet
          profile={currentUser}
          subscriptionLabel={
            currentUser?.subscription_tier === 'trial'   ? tPods('trial') :
            currentUser?.subscription_tier === 'premium' ? tPods('premium') :
            tPods('basic')
          }
          onLogout={() => { setSheet(null); logout(); }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'notifications' && (
        <NotifSheet
          notifications={notifList}
          onMarkRead={(id) => {
            setNotifList(prev => prev.map(n => n.id === id ? { ...n, read_at: n.read_at || new Date().toISOString() } : n));
            setNotifUnread(prev => Math.max(0, prev - 1));
            apiFetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [id] }) }).catch(() => {});
          }}
          onMarkAllRead={() => {
            setNotifList(prev => prev.map(n => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
            setNotifUnread(0);
            apiFetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ all: true }) }).catch(() => {});
          }}
          onClose={() => setSheet(null)}
        />
      )}

      {/* ── Collective context menu sheet ── */}
      {(() => {
        const menuCol = collectives.find(c => c.id === colMenuId);
        if (!menuCol) return null;
        return (
          <Sheet isOpen={!!colMenuId} onClose={() => setColMenuId(null)} zIndex={80}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingBottom: 4 }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, lineHeight: 1.1, color: '#0E1116' }}>{menuCol.name}</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#5A5F68' }}>{t('pageTitle')}</span>
            </div>
            {!menuCol.is_inclusive && (
              <SheetRow icon={<ArrowUpRight size={20} />} label={t('menuManageSubscription')} onClick={() => { setColMenuId(null); window.location.href = '/elofizetes'; }} />
            )}
            <SheetRow icon={<Trash2 size={20} />} label={t('menuDelete')} danger onClick={() => { setColMenuId(null); handleDelete(menuCol); }} />
          </Sheet>
        );
      })()}

      <CreateCollectiveSheets
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={actions.create}
        onCancelled={() => setAlertModal({ variant: 'warning', title: t('cancelledGateTitle'), message: t('cancelledGateMsg') })}
        isPremium={isPremium}
        canCreateCollective={canCreateCollective}
        premiumSubScheduledCancel={premiumSubScheduledCancel}
      />

      <InviteMemberSheet
        collective={inviteCollective}
        onClose={() => setInviteCollective(null)}
        onInvite={actions.invite}
        onSent={(email) => setAlertModal({ variant: 'success', title: t('inviteSuccessTitle'), message: t('inviteSentMsg', { email }) })}
      />

      {/* ── Delete modal ── */}
      <Modal isOpen={!!deleteModal} onClose={() => !deleteConfirming && setDeleteModal(null)} title={t('deleteTitle')}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', padding: '0.75rem', borderRadius: 'var(--radius-md)', background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', marginBottom: '1rem' }}>
          <AlertTriangle size={18} color="var(--danger)" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <div style={{ fontSize: '0.825rem', color: 'var(--danger-text)', lineHeight: 1.5 }}>
            <strong>{t('deleteIrreversible')}</strong>
            <ul style={{ margin: '0.4rem 0 0 1rem', padding: 0 }}>
              <li>{t('deleteContentItem1')}</li><li>{t('deleteContentItem2')}</li>
              <li>{t('deleteContentItem3')}</li><li>{t('deleteContentItem4')}</li>
            </ul>
          </div>
        </div>
        <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>{t('deleteConfirmPrompt')} <strong>{deleteModal?.name}</strong></p>
        <input maxLength={LIMIT.name} type="text" autoFocus placeholder={deleteModal?.name} value={deleteInput} onChange={e => setDeleteInput(e.target.value)} disabled={deleteConfirming}
          style={{ height: 56, border: 0, borderRadius: 20, background: 'var(--bg-subtle)', padding: '0 16px', fontSize: 17, fontWeight: 500, color: 'var(--text-primary)', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 10px 20px -16px rgba(14,17,22,0.1)', width: '100%', boxSizing: 'border-box', outline: 'none', marginBottom: '0.5rem' }}
        />
        <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          <button type="button" onClick={() => setDeleteModal(null)} disabled={deleteConfirming} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: deleteConfirming ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: deleteConfirming ? 0.4 : 1 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
          <button type="button" disabled={deleteInput !== deleteModal?.name || deleteConfirming} onClick={executeDelete} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: 'var(--danger)', color: '#fff', fontSize: 17, fontWeight: 700, cursor: deleteInput !== deleteModal?.name || deleteConfirming ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: deleteInput !== deleteModal?.name || deleteConfirming ? 0.4 : 1 }}>
            {deleteConfirming ? <><Loader2 size={18} className="animate-spin" /> {t('deleting')}</> : <><Trash2 size={18} /> {t('deleteButton')}</>}
          </button>
        </div>
      </Modal>

      <Modal isOpen={!!deleteBlockedModal} onClose={() => setDeleteBlockedModal(null)} title={t('deleteTitle')}>
        {deleteBlockedModal && (
          <>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderRadius: 14, background: '#FFF7ED', border: '1px solid #FED7AA', marginBottom: 16 }}>
              <AlertTriangle size={18} color="#C2410C" style={{ flexShrink: 0, marginTop: 1 }} />
              <span style={{ fontSize: 14, color: '#7C2D12', lineHeight: 1.5 }}>
                {t('deleteBlockedActiveMsg', { name: deleteBlockedModal.name })}
              </span>
            </div>
            <Link href="/elofizetes" onClick={() => setDeleteBlockedModal(null)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: 60, border: 0, borderRadius: 30, background: '#1e3a8a', color: '#fff', fontSize: 17, fontWeight: 700, textDecoration: 'none' }}>
              {t('deleteBlockedManageBtn')}
            </Link>
            <button type="button" onClick={() => setDeleteBlockedModal(null)} style={{ width: '100%', height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: 'pointer', marginTop: 8 }}>
              {t('cancel')}
            </button>
          </>
        )}
      </Modal>

      <ConfirmModal isOpen={!!confirmModal} onClose={() => setConfirmModal(null)} onConfirm={() => confirmModal?.onConfirm()} title={confirmModal?.title ?? t('confirmation')} message={confirmModal?.message} confirmLabel={confirmModal?.confirmLabel} />
      <AlertModal isOpen={!!alertModal} onClose={() => setAlertModal(null)} message={alertModal?.message} variant={alertModal?.variant ?? 'error'} title={alertModal?.title} action={alertModal?.action} />
    </div>
  );
}
