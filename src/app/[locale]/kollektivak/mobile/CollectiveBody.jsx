'use client';

import { useState } from 'react';
import Link from 'next/link';
import { TIER_DISPLAY } from '@/lib/collectivesService';
import { formatDate } from '@/lib/constants';
import Sheet from '@/components/mobile/Sheet';
import { Mail, Crown, UserCheck, Ban, UserMinus, Trash2, Loader2, ArrowUpRight, AlertCircle, X, CheckCircle2 } from 'lucide-react';
import { STATUS_LABEL, LIFECYCLE_BADGE } from './collectiveLabels';

export const CARD_SH = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,.70), 0 3px 6px -2px rgba(0,0,0,.30)';

export function SheetRow({ icon, label, onClick, danger, disabled }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} style={{ width: '100%', minHeight: 60, boxSizing: 'border-box', padding: '10px 14px', border: 0, borderRadius: 22, background: '#fff', color: danger ? '#B71C1C' : '#0E1116', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, fontSize: 16, fontWeight: 700, cursor: disabled ? 'default' : 'pointer', boxShadow: 'inset 0 1px 0 #fff, 0 12px 22px -18px rgba(0,0,0,0.35)', opacity: disabled ? 0.5 : 1 }}>
      <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: danger ? '#FDECEC' : '#F1F1F3', color: danger ? '#B71C1C' : '#1A1D23', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </span>
      {label}
    </button>
  );
}

// ── Collective body — rendered inside each open pod ───────────────────────────
export function CollectiveBody({ collective, transfers, colors, currentUser, t, onInvite, onDelete, onRemoveMember, onBlockMember, onRetract, onReInvite, onTransferResponse, blockingId, reInvitingId, retractingId, respondingTransferId }) {
  const { bg, fg } = colors;
  const [inviteGateOpen, setInviteGateOpen] = useState(false);
  const isOwner        = collective.my_role === 'owner';
  const isInclusive    = collective.is_inclusive ?? false;
  const colStatus      = collective.status ?? 'active';
  const isNotActivated = colStatus === 'not_activated';
  const isFrozen       = colStatus === 'frozen';
  const activeMembers  = (collective.members || []).filter(m => m.status === 'active');
  const blockedMembers = (collective.members || []).filter(m => m.status === 'blocked');
  const pendingInvs    = collective.pending_invitations  || [];
  const declinedInvs   = collective.declined_invitations || [];
  const subStatus      = collective.subscription_status ?? 'active';
  const isInclusiveFrozen = isInclusive && (subStatus === 'canceled' || subStatus === 'expired' || isFrozen);
  const tier      = TIER_DISPLAY?.[collective.collective_tier] ?? null;
  const usedSeats = activeMembers.filter(m => m.role !== 'owner').length + pendingInvs.length;

  function SecHead({ children }) {
    return <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.55)', padding: '4px 2px 0' }}>{children}</div>;
  }

  function MemberCard({ member }) {
    const isSelf      = member.user_id === currentUser?.id;
    const isThisOwner = member.role === 'owner';
    const isBlocked   = member.status === 'blocked';
    const busy        = blockingId === member.user_id;
    return (
      <div style={{ background: '#fff', borderRadius: 20, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: CARD_SH }}>
        <div style={{ width: 40, height: 40, borderRadius: 20, flexShrink: 0, background: isThisOwner ? `${bg}22` : '#F1F1F3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {isThisOwner ? <Crown size={18} color={bg} /> : isBlocked ? <Ban size={18} color="#B71C1C" /> : <UserCheck size={18} color="#5A5F68" />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {member.display_name}
            {isSelf && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 800, background: `${bg}22`, color: bg, padding: '1px 6px', borderRadius: 999 }}>{t('selfBadge')}</span>}
          </div>
          <div style={{ fontSize: 12, color: '#8A8F98' }}>{member.email}</div>
        </div>
        {isOwner && !isThisOwner && (
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button type="button" onClick={() => onBlockMember(collective, member, isBlocked ? 'unblock' : 'block')} disabled={busy} style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 22, background: isBlocked ? '#E7F4EC' : '#F1F1F3', color: isBlocked ? '#14532D' : '#5A5F68', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : isBlocked ? <CheckCircle2 size={14} /> : <Ban size={14} />}
            </button>
            <button type="button" onClick={() => onRemoveMember(collective, member)} style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 22, background: '#B71C1C', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <UserMinus size={14} />
            </button>
          </div>
        )}
        {!isOwner && isSelf && (
          <button type="button" onClick={() => onRemoveMember(collective, member)} style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 22, background: '#B71C1C', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <UserMinus size={14} />
          </button>
        )}
      </div>
    );
  }

  // Not-activated: show activate + delete only, no member management
  if (isOwner && isNotActivated) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ background: '#FFF4CD', borderRadius: 16, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: '#B45309' }}>{t('notActivatedBannerTitle')}</span>
        </div>
        <Link href={`/elofizetes?activate=${collective.id}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 26, background: '#B45309', color: '#fff', fontSize: 15, fontWeight: 700, textDecoration: 'none' }}>
          {t('activateBtn')}
        </Link>
        <button type="button" onClick={onDelete} style={{ width: '100%', height: 52, border: '1.5px solid #B71C1C', borderRadius: 26, background: '#fff', color: '#B71C1C', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
          {t('deleteNotActivated')}
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>

      {/* Status badge + seat count */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {colStatus !== 'active' && (
          <span style={{ fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 999, background: LIFECYCLE_BADGE[colStatus]?.bg, color: LIFECYCLE_BADGE[colStatus]?.color }}>
            {LIFECYCLE_BADGE[colStatus]?.label}
          </span>
        )}
        {tier && (
          <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.65)' }}>
            {t('seatsUsed', { used: usedSeats, total: tier.seats })}
          </span>
        )}
      </div>

      {/* Frozen warning */}
      {isInclusiveFrozen && (
        <div style={{ background: '#FDECEC', borderRadius: 16, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <AlertCircle size={16} color="#B71C1C" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: '#B71C1C' }}>{t('premiumNeeded')}</span>
          <Link href="/elofizetes" style={{ flexShrink: 0, fontSize: 12, fontWeight: 700, color: '#fff', textDecoration: 'none', background: '#B71C1C', padding: '4px 10px', borderRadius: 999 }}>
            {t('restorePremiumLink')}
          </Link>
        </div>
      )}

      {/* Subscription strip for non-inclusive */}
      {isOwner && !isInclusive && (
        <div style={{ background: 'rgba(255,255,255,0.10)', borderRadius: 14, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.9)' }}>{STATUS_LABEL[subStatus] ?? subStatus}</span>
          <Link href="/elofizetes" style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color: fg, textDecoration: 'none', background: 'rgba(255,255,255,0.18)', padding: '4px 10px', borderRadius: 999, display: 'flex', alignItems: 'center', gap: 4 }}>
            {t('menuManageSubscription')} <ArrowUpRight size={11} />
          </Link>
        </div>
      )}

      {/* Active members */}
      {activeMembers.length > 0 && (
        <>
          <SecHead>{t('activeMembers', { count: activeMembers.length })}</SecHead>
          {activeMembers.map(m => <MemberCard key={m.user_id} member={m} />)}
        </>
      )}

      {/* Blocked */}
      {isOwner && blockedMembers.length > 0 && (
        <>
          <SecHead>{t('blockedMembers')}</SecHead>
          {blockedMembers.map(m => <MemberCard key={m.user_id} member={m} />)}
        </>
      )}

      {/* Pending invitations */}
      {isOwner && pendingInvs.length > 0 && (
        <>
          <SecHead>{t('pendingInvitationsSection')}</SecHead>
          {pendingInvs.map(inv => (
            <div key={inv.id} style={{ background: '#fff', borderRadius: 20, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: CARD_SH }}>
              <div style={{ width: 40, height: 40, borderRadius: 20, flexShrink: 0, background: '#FFF1E0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Mail size={18} color="#8A4200" />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inv.email}</div>
                <div style={{ fontSize: 12, color: '#8A4200' }}>{formatDate(inv.created_at)}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button type="button" disabled={reInvitingId === inv.id} onClick={() => onReInvite(collective.id, inv.email)} style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 22, background: '#F1F1F3', color: '#5A5F68', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {reInvitingId === inv.id ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                </button>
                <button type="button" disabled={retractingId === inv.id} onClick={() => onRetract(inv)} style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 22, background: '#B71C1C', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {retractingId === inv.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                </button>
              </div>
            </div>
          ))}
        </>
      )}

      {/* Declined */}
      {isOwner && declinedInvs.length > 0 && (
        <>
          <SecHead>{t('declinedInvitations')}</SecHead>
          {declinedInvs.map(inv => (
            <div key={inv.id} style={{ background: '#fff', borderRadius: 20, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: CARD_SH, opacity: 0.65 }}>
              <div style={{ width: 40, height: 40, borderRadius: 20, flexShrink: 0, background: '#FDECEC', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <X size={18} color="#B71C1C" />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{inv.email}</div>
                <div style={{ fontSize: 12, color: '#B71C1C' }}>{formatDate(inv.created_at)}</div>
              </div>
              <button type="button" disabled={reInvitingId === inv.id} onClick={() => onReInvite(collective.id, inv.email)} style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 22, background: '#F1F1F3', color: '#5A5F68', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {reInvitingId === inv.id ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
              </button>
            </div>
          ))}
        </>
      )}

      {/* Transfer requests */}
      {isOwner && transfers.length > 0 && (
        <>
          <SecHead>{t('transferRequests')} ({transfers.length})</SecHead>
          {transfers.map(req => {
            const DOC_LABEL = { project: t('docTypeProject'), quote: t('docTypeQuote'), survey: t('docTypeSurvey') };
            const busy = respondingTransferId === req.id;
            return (
              <div key={req.id} style={{ background: '#fff', borderRadius: 20, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: CARD_SH }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 40, height: 40, borderRadius: 20, flexShrink: 0, background: `${bg}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <ArrowUpRight size={18} color={bg} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{req.document_title || t('unnamed')}</div>
                    <div style={{ fontSize: 12, color: '#5A5F68' }}>{DOC_LABEL[req.document_type]} · {req.requester?.display_name || req.requester?.email}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" disabled={busy} onClick={() => onTransferResponse(req, 'reject')} style={{ flex: 1, height: 40, border: '1px solid #B71C1C', borderRadius: 20, background: '#fff', color: '#B71C1C', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />} {t('rejectTransferLabel')}
                  </button>
                  <button type="button" disabled={busy} onClick={() => onTransferResponse(req, 'accept')} style={{ flex: 1, height: 40, border: 0, borderRadius: 20, background: bg, color: fg, fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} {t('accept')}
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}

      {/* Context menu row */}
      <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
        {isOwner && (
          <button type="button" onClick={subStatus === 'active' ? onInvite : () => setInviteGateOpen(true)} style={{ flex: 1, height: 52, border: 0, borderRadius: 26, background: subStatus === 'active' ? bg : 'rgba(255,255,255,0.1)', color: subStatus === 'active' ? fg : 'rgba(255,255,255,0.6)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Mail size={18} /> {t('menuInvite')}
          </button>
        )}
        {!isOwner && (
          <button type="button" onClick={() => onRemoveMember(collective, activeMembers.find(m => m.user_id === currentUser?.id))} style={{ flex: 1, height: 52, border: '1px solid rgba(255,255,255,0.3)', borderRadius: 26, background: 'transparent', color: 'rgba(255,255,255,0.8)', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <UserMinus size={18} /> {t('leaveCollective')}
          </button>
        )}
      </div>

      {/* Invite gate — subscription not active */}
      <Sheet isOpen={inviteGateOpen} onClose={() => setInviteGateOpen(false)} footer={
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={() => setInviteGateOpen(false)} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
          <button type="button" onClick={() => { setInviteGateOpen(false); window.location.href = '/elofizetes'; }} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
            {t('restorePremiumBtn')}
          </button>
        </div>
      }>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, lineHeight: 1.1, color: '#0E1116' }}>{t('inviteGateTitle')}</span>
        <div style={{ background: '#FFF8EC', border: '1px solid #F5C842', borderRadius: 16, padding: '14px 16px', fontSize: 14, color: '#7A4F00', lineHeight: 1.6 }}>
          {t('inviteGateMsg')}
        </div>
      </Sheet>

    </div>
  );
}
