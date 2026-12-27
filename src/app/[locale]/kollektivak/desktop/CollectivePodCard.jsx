'use client';

import { Crown, UserCheck, Ban, UserMinus, Loader2, ShieldCheck, Users, Mail, Trash2, X, CheckCircle2, ArrowUpRight, AlertCircle, Pencil, Check, MoreHorizontal, ChevronRight, ChevronDown, Rocket } from 'lucide-react';
import { useState } from 'react';
import { formatDate } from '@/lib/constants';
import { podColor } from '@/lib/podColor';
import { TIER_DISPLAY } from '@/lib/collectivesService';
import Link from 'next/link';
import { LIMIT } from '@/lib/textLimits';
import UpgradePrompt from '@/components/UpgradePrompt';

export const CARD_SH = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,.70), 0 3px 6px -2px rgba(0,0,0,.30)';

export const ROLE_COLOR = {
  owner:       '#6F93FF',
  admin:       '#FFC83D',
  contributor: '#5DDC96',
};

export const ROLE_BG = {
  owner:       'rgba(111,147,255,0.18)',
  admin:       'rgba(255,200,61,0.18)',
  contributor: 'rgba(93,220,150,0.18)',
};

export const STATUS_LABEL = {
  active:           'Aktív',
  scheduled_cancel: 'Lemondás ütemezve',
  canceled:         'Lemondva',
  expired:          'Lejárt',
  paused:           'Szüneteltetett',
  past_due:         'Késedelmes',
};

export function SecHead({ children }) {
  return (
    <div style={{
      fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase',
      color: '#8A8F98', padding: '8px 2px 2px',
    }}>
      {children}
    </div>
  );
}

export function MemberRow({ member, collective, isOwner, currentUser, t, onRemoveMember, onBlockMember, blockingId, podBg }) {
  const isSelf      = member.user_id === currentUser?.id;
  const isThisOwner = member.role === 'owner';
  const isBlocked   = member.status === 'blocked';
  const busy        = blockingId === member.user_id;
  return (
    <div style={{
      background: '#fff', borderRadius: 16, padding: '10px 14px',
      display: 'flex', alignItems: 'center', gap: 12,
      boxShadow: CARD_SH, opacity: isBlocked ? 0.7 : 1,
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 18, flexShrink: 0,
        background: isThisOwner ? `${podBg}22` : '#F1F1F3',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {isThisOwner
          ? <Crown size={16} color={podBg} />
          : isBlocked
            ? <Ban size={16} color="#B71C1C" />
            : <UserCheck size={16} color="#5A5F68" />
        }
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {member.display_name}
          {isSelf && (
            <span style={{ fontSize: 10, fontWeight: 800, background: `${podBg}22`, color: podBg, padding: '1px 6px', borderRadius: 999 }}>
              {t('selfBadge')}
            </span>
          )}
          <span style={{ fontSize: 10, fontWeight: 800, background: ROLE_BG[member.role], color: ROLE_COLOR[member.role], padding: '1px 6px', borderRadius: 999 }}>
            {t(member.role)}
          </span>
        </div>
        <div style={{ fontSize: 12, color: '#8A8F98' }}>{member.email}</div>
      </div>
      {isOwner && !isThisOwner && (
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => onBlockMember(collective, member, isBlocked ? 'unblock' : 'block')}
            disabled={busy}
            title={isBlocked ? t('unblockConfirmLabel') : t('blockedLabel')}
            style={{ width: 36, height: 36, border: 0, borderRadius: 18, background: isBlocked ? '#E7F4EC' : '#F1F1F3', color: isBlocked ? '#14532D' : '#5A5F68', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : isBlocked ? <ShieldCheck size={14} /> : <Ban size={14} />}
          </button>
          <button
            type="button"
            onClick={() => onRemoveMember(collective, member)}
            style={{ width: 36, height: 36, border: 0, borderRadius: 18, background: '#FDECEC', color: '#B71C1C', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <UserMinus size={14} />
          </button>
        </div>
      )}
      {!isOwner && isSelf && (
        <button
          type="button"
          onClick={() => onRemoveMember(collective, member)}
          style={{ width: 36, height: 36, border: 0, borderRadius: 18, background: '#FDECEC', color: '#B71C1C', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >
          <UserMinus size={14} />
        </button>
      )}
    </div>
  );
}

export function CollectivePodCard({
  collective, currentUser, t, initialExpanded = false,
  onInvite, onRename, onRemoveMember, onBlockMember, onRetract, onReInvite,
  onDelete, onTransferResponse,
  reInvitingId, retractingId, blockingId, respondingTransferId,
}) {
  const [inviteGateOpen, setInviteGateOpen] = useState(false);
  const colors = podColor(collective.color_slot ?? collective.id);
  const [expanded,    setExpanded]    = useState(initialExpanded);
  const [menuOpen,    setMenuOpen]    = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameValue,   setNameValue]   = useState(collective.name);
  const [savingName,  setSavingName]  = useState(false);

  const isOwner        = collective.my_role === 'owner';
  const isInclusive    = collective.is_inclusive ?? false;
  const colStatus      = collective.status ?? 'active';
  const isNotActivated = colStatus === 'not_activated';
  const isFrozen       = colStatus === 'frozen';
  const activeMembers  = (collective.members || []).filter(m => m.status === 'active');
  const blockedMembers = (collective.members || []).filter(m => m.status === 'blocked');
  const pendingInvs    = collective.pending_invitations  || [];
  const declinedInvs   = collective.declined_invitations || [];
  const transfers      = collective._transferRequests    || [];
  const subStatus      = collective.subscription_status ?? 'active';
  const isInclusiveFrozen = isInclusive && (subStatus === 'canceled' || subStatus === 'expired' || isFrozen);
  const tier     = TIER_DISPLAY?.[collective.collective_tier] ?? null;
  const usedSeats = activeMembers.filter(m => m.role !== 'owner').length + pendingInvs.length;

  const STATUS_BADGE = {
    not_activated: { label: t('statusNotActivated'), bg: '#FFF4CD', color: '#B45309' },
    frozen:        { label: t('statusFrozen'),        bg: '#FDECEC', color: '#B71C1C' },
    active:        { label: t('statusActive'),        bg: '#E7F4EC', color: '#14532D' },
  };
  const statusBadge = STATUS_BADGE[colStatus] || STATUS_BADGE.active;

  async function saveName() {
    const name = nameValue.trim();
    if (!name || name === collective.name) { setEditingName(false); return; }
    setSavingName(true);
    try {
      await onRename(collective.id, name);
      setSavingName(false);
      setEditingName(false);
    } finally {
      setSavingName(false);
    }
  }

  const podBg = colors.bg;

  const hasBody = expanded && (
    (activeMembers.length > 0) || (blockedMembers.length > 0) ||
    (isOwner && pendingInvs.length > 0) || (isOwner && declinedInvs.length > 0) ||
    (isOwner && transfers.length > 0)
  );

  return (
    <div style={{ borderRadius: 24, overflow: 'hidden' }}>

      {/* ── Dark pod header ─────────────────────────────────────────────────── */}
      <div style={{ background: colors.deep, padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>

      {/* Icon + name + actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ width: 48, height: 48, borderRadius: 16, flexShrink: 0, background: `${podBg}28`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Users size={24} color={podBg} />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Status badge */}
          <span style={{ alignSelf: 'flex-start', fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.18)', color: '#fff' }}>
            {statusBadge.label}
          </span>
          {isOwner && editingName ? (
            <form onSubmit={e => { e.preventDefault(); saveName(); }} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
              <input maxLength={LIMIT.name}
                autoFocus
                className="dk-input"
                value={nameValue}
                onChange={e => setNameValue(e.target.value)}
                onBlur={saveName}
                onKeyDown={e => e.key === 'Escape' && setEditingName(false)}
                disabled={savingName}
                style={{ flex: 1, fontSize: 18, fontWeight: 700, color: '#0E1116' }}
              />
              <button type="submit" style={{ width: 36, height: 36, flexShrink: 0, border: 0, borderRadius: 18, background: 'rgba(255,255,255,0.14)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {savingName ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              </button>
            </form>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
              <span
                onClick={() => isOwner && (setEditingName(true), setNameValue(collective.name))}
                style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: '#fff', cursor: isOwner ? 'text' : 'default', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={isOwner ? t('renameTooltip') : undefined}
              >
                {collective.name}
              </span>
              {isOwner && <Pencil size={12} color="rgba(255,255,255,0.35)" style={{ flexShrink: 0 }} />}
            </div>
          )}
          <div style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.6)', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span>{activeMembers.length} {t('activeCount', { count: activeMembers.length }).replace(String(activeMembers.length) + ' ', '')}</span>
            {!isOwner && (
              <span style={{ background: ROLE_BG[collective.my_role], color: ROLE_COLOR[collective.my_role], fontSize: 10, fontWeight: 800, padding: '1px 7px', borderRadius: 999 }}>
                {t(collective.my_role)}
              </span>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 8, flexShrink: 0, alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setExpanded(v => !v)}
            aria-label={expanded ? 'Összecsukás' : 'Kibontás'}
            style={{ width: 40, height: 40, border: 0, borderRadius: 20, background: 'rgba(255,255,255,0.12)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
          >
            <ChevronDown size={18} style={{ transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s ease' }} />
          </button>
          {/* Not-activated: Activate + Delete only */}
          {isOwner && isNotActivated && (
            <>
              <Link
                href={`/elofizetes?activate=${collective.id}`}
                className="dk-btn dk-btn-w"
                style={{ height: 40, fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
              >
                <Rocket size={15} /> {t('activateBtn')}
              </Link>
              <button
                type="button"
                onClick={() => onDelete(collective)}
                style={{ height: 40, padding: '0 14px', border: '1px solid rgba(255,255,255,0.3)', borderRadius: 20, background: 'transparent', color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Trash2 size={15} /> {t('deleteNotActivated')}
              </button>
            </>
          )}
          {/* Invite stays clickable; a suspended team answers with the upgrade prompt */}
          <UpgradePrompt target="premium" isOpen={inviteGateOpen} onClose={() => setInviteGateOpen(false)} />
          {isOwner && !isNotActivated && (
            <button type="button" className="dk-btn dk-btn-g" onClick={() => (subStatus === 'active' && !isFrozen ? onInvite(collective) : setInviteGateOpen(true))} style={{ height: 40, fontSize: 14 }}>
              <Mail size={15} /> {t('menuInvite')}
            </button>
          )}
          {isOwner && !isNotActivated && (
            <div style={{ position: 'relative' }}>
              <button type="button" onClick={() => setMenuOpen(v => !v)} style={{ width: 40, height: 40, border: 0, borderRadius: 20, background: 'rgba(255,255,255,0.14)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <MoreHorizontal size={18} />
              </button>
              {menuOpen && (
                <>
                  <div onClick={() => setMenuOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 10 }} />
                  <div style={{ position: 'absolute', right: 0, top: 'calc(100% + 4px)', zIndex: 20, background: '#fff', border: '1px solid #EDEBE5', borderRadius: 16, boxShadow: '0 4px 16px rgba(0,0,0,0.12)', minWidth: 220, overflow: 'hidden' }}>
                    {!isInclusive && (
                      <Link href="/elofizetes" onClick={() => setMenuOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', fontSize: 14, fontWeight: 600, color: '#0E1116', textDecoration: 'none' }}>
                        <ChevronRight size={15} color="#6F93FF" /> {t('menuManageSubscription')}
                      </Link>
                    )}
                    <div style={{ height: 1, background: '#EDEBE5' }} />
                    <button type="button" onClick={() => { setMenuOpen(false); onDelete(collective); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 600, color: '#B71C1C', textAlign: 'left' }}>
                      <Trash2 size={15} /> {t('menuDelete')}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          {!isOwner && (
            <button
              type="button"
              className="dk-btn"
              onClick={() => onRemoveMember(collective, activeMembers.find(m => m.user_id === currentUser?.id))}
              style={{ height: 40, fontSize: 14, background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)', border: '1px solid rgba(255,255,255,0.2)' }}
            >
              <UserMinus size={15} /> {t('leaveCollective')}
            </button>
          )}
        </div>
      </div>

      {/* Frozen warning — inclusive (Premium lapsed) */}
      {isInclusiveFrozen && (
        <div style={{ background: '#FDECEC', borderRadius: 14, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <AlertCircle size={15} color="#B71C1C" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: '#B71C1C' }}>{t('premiumNeeded')}</span>
          <Link href="/elofizetes" style={{ fontSize: 12, fontWeight: 700, color: '#fff', background: '#B71C1C', padding: '4px 10px', borderRadius: 999, textDecoration: 'none', flexShrink: 0 }}>
            {t('restorePremiumLink')}
          </Link>
        </div>
      )}

      {/* Frozen warning — paid collective */}
      {isFrozen && !isInclusive && (
        <div style={{ background: '#FDECEC', borderRadius: 14, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <AlertCircle size={15} color="#B71C1C" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: '#B71C1C' }}>{t('frozenBannerTitle')}</span>
          <Link href="/elofizetes" style={{ fontSize: 12, fontWeight: 700, color: '#fff', background: '#B71C1C', padding: '4px 10px', borderRadius: 999, textDecoration: 'none', flexShrink: 0 }}>
            {t('frozenBannerBtn')}
          </Link>
        </div>
      )}

      {/* Subscription strip for non-inclusive owners */}
      {isOwner && !isInclusive && (
        <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.9)' }}>
            {STATUS_LABEL[subStatus] ?? subStatus}
          </span>
          {tier && (
            <>
              <span style={{ color: 'rgba(255,255,255,0.35)', fontSize: 12 }}>·</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.75)' }}>
                {tier.seats} {t('seats')} · {t('seatsUsed', { used: usedSeats, total: tier.seats })}
              </span>
            </>
          )}
          <Link href="/elofizetes" style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color: '#fff', textDecoration: 'none', background: 'rgba(255,255,255,0.14)', padding: '4px 10px', borderRadius: 999, display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            {t('menuManageSubscription')} <ArrowUpRight size={11} />
          </Link>
        </div>
      )}

      </div>{/* end dark header */}

      {/* ── White body ──────────────────────────────────────────────────────── */}
      {hasBody && (
      <div style={{ background: '#fff', padding: '14px 20px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>

      {/* Members — collapsible */}
      {expanded && activeMembers.length > 0 && (
        <>
          <SecHead>{t('activeMembers', { count: activeMembers.length })}</SecHead>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {activeMembers.map(m => (
              <MemberRow
                key={m.user_id}
                member={m}
                collective={collective}
                isOwner={isOwner}
                currentUser={currentUser}
                t={t}
                onRemoveMember={onRemoveMember}
                onBlockMember={onBlockMember}
                blockingId={blockingId}
                podBg={podBg}
              />
            ))}
          </div>
        </>
      )}

      {expanded && isOwner && blockedMembers.length > 0 && (
        <>
          <SecHead>{t('blockedMembers')}</SecHead>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {blockedMembers.map(m => (
              <MemberRow
                key={m.user_id}
                member={m}
                collective={collective}
                isOwner={isOwner}
                currentUser={currentUser}
                t={t}
                onRemoveMember={onRemoveMember}
                onBlockMember={onBlockMember}
                blockingId={blockingId}
                podBg={podBg}
              />
            ))}
          </div>
        </>
      )}

      {expanded && isOwner && pendingInvs.length > 0 && (
        <>
          <SecHead>{t('pendingInvitationsSection')}</SecHead>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {pendingInvs.map(inv => (
              <div key={inv.id} style={{ background: '#fff', borderRadius: 16, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: CARD_SH }}>
                <div style={{ width: 36, height: 36, borderRadius: 18, flexShrink: 0, background: '#FFF1E0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Mail size={16} color="#8A4200" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inv.email}</div>
                  <div style={{ fontSize: 12, color: '#8A4200' }}>{t('inviteSentDate', { date: formatDate(inv.created_at) })}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button type="button" disabled={reInvitingId === inv.id} onClick={() => onReInvite(collective.id, inv.email)} title={t('resendBtn')} style={{ width: 36, height: 36, border: 0, borderRadius: 18, background: '#F1F1F3', color: '#5A5F68', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {reInvitingId === inv.id ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                  </button>
                  <button type="button" disabled={retractingId === inv.id} onClick={() => onRetract(inv)} title={t('retractBtn')} style={{ width: 36, height: 36, border: 0, borderRadius: 18, background: '#FDECEC', color: '#B71C1C', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {retractingId === inv.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {expanded && isOwner && declinedInvs.length > 0 && (
        <>
          <SecHead>{t('declinedInvitations')}</SecHead>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {declinedInvs.map(inv => (
              <div key={inv.id} style={{ background: '#fff', borderRadius: 16, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: CARD_SH, opacity: 0.65 }}>
                <div style={{ width: 36, height: 36, borderRadius: 18, flexShrink: 0, background: '#FDECEC', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <X size={16} color="#B71C1C" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{inv.email}</div>
                  <div style={{ fontSize: 12, color: '#B71C1C' }}>{formatDate(inv.created_at)}</div>
                </div>
                <button type="button" disabled={reInvitingId === inv.id} onClick={() => onReInvite(collective.id, inv.email)} title={t('resendBtn')} style={{ width: 36, height: 36, border: 0, borderRadius: 18, background: '#F1F1F3', color: '#5A5F68', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {reInvitingId === inv.id ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {expanded && isOwner && transfers.length > 0 && (
        <>
          <SecHead>{t('transferRequests')} ({transfers.length})</SecHead>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {transfers.map(req => {
              const DOC_LABEL = { project: t('docTypeProject'), quote: t('docTypeQuote'), survey: t('docTypeSurvey') };
              const busy = respondingTransferId === req.id;
              return (
                <div key={req.id} style={{ background: '#fff', borderRadius: 16, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: CARD_SH }}>
                  <div style={{ width: 36, height: 36, borderRadius: 18, flexShrink: 0, background: `${podBg}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <ArrowUpRight size={16} color={podBg} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{req.document_title || t('unnamed')}</div>
                    <div style={{ fontSize: 12, color: '#5A5F68' }}>
                      {DOC_LABEL[req.document_type]} · {req.requester?.display_name || req.requester?.email} · {formatDate(req.created_at)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                    <button type="button" disabled={busy} onClick={() => onTransferResponse(req, 'reject')} style={{ height: 36, padding: '0 14px', border: '1px solid #B71C1C', borderRadius: 18, background: '#fff', color: '#B71C1C', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                      {busy ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />} {t('rejectTransferLabel')}
                    </button>
                    <button type="button" disabled={busy} onClick={() => onTransferResponse(req, 'accept')} style={{ height: 36, padding: '0 14px', border: 0, borderRadius: 18, background: podBg, color: colors.fg ?? '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                      {busy ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} {t('accept')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      </div>
      )}

    </div>
  );
}
