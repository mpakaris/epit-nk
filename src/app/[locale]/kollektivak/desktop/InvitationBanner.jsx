'use client';

import { podColor } from '@/lib/podColor';
import { Mail, Loader2, X, CheckCircle2 } from 'lucide-react';

export function InvitationBanner({ inv, responding, respondingAction, onAccept, onDecline, t }) {
  const busy   = responding === inv.id;
  const colors = podColor(inv.id || inv.collective_name || '');
  return (
    <div className="dk-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{ width: 44, height: 44, borderRadius: 15, flexShrink: 0, background: `${colors.bg}22`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Mail size={22} color={colors.bg} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, fontSize: 17, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {inv.collective_name}
        </div>
        <div style={{ fontSize: 13, color: '#5A5F68' }}>
          {t('invitedBy')} <strong>{inv.inviter_name || t('unknown')}</strong>
          {' · '}
          {new Date(inv.created_at).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
        <button type="button" disabled={busy} onClick={() => onDecline(inv)} style={{ height: 40, padding: '0 16px', border: '1.5px solid #B71C1C', borderRadius: 20, background: '#fff', color: '#B71C1C', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
          {busy && respondingAction === 'decline' ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />} {t('decline')}
        </button>
        <button type="button" disabled={busy} onClick={() => onAccept(inv)} style={{ height: 40, padding: '0 16px', border: 0, borderRadius: 20, background: colors.bg, color: colors.fg ?? '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
          {busy && respondingAction === 'accept' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} {t('accept')}
        </button>
      </div>
    </div>
  );
}
