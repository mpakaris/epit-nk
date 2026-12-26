'use client';

import { podColor } from '@/lib/podColor';
import { Mail, Loader2, X, CheckCircle2 } from 'lucide-react';

// ── Invitation card (above pods, light background) ────────────────────────────
export function InvitationCard({ inv, responding, respondingAction, onAccept, onDecline, t }) {
  const busy = responding === inv.id;
  const colors = podColor(inv.id || inv.collective_name || '');
  return (
    <div style={{ background: '#fff', borderRadius: 22, padding: '14px 16px', boxShadow: '0 2px 12px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 44, height: 44, borderRadius: 15, flexShrink: 0, background: `${colors.bg}22`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Mail size={22} color={colors.bg} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: "'Bricolage Grotesque', 'Plus Jakarta Sans', sans-serif", fontWeight: 700, fontSize: 17, color: '#0E1116' }}>{inv.collective_name}</div>
          <div style={{ fontSize: 13, color: '#5A5F68' }}>
            {t('invitedBy')} <strong>{inv.inviter_name || t('unknown')}</strong>
            {' · '}
            {new Date(inv.created_at).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" disabled={busy} onClick={() => onDecline(inv)} style={{ flex: 1, height: 48, border: '1.5px solid #B71C1C', borderRadius: 24, background: '#fff', color: '#B71C1C', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          {busy && respondingAction === 'decline' ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />} {t('decline')}
        </button>
        <button type="button" disabled={busy} onClick={() => onAccept(inv)} style={{ flex: 1, height: 48, border: 0, borderRadius: 24, background: colors.bg, color: colors.fg, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          {busy && respondingAction === 'accept' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} {t('accept')}
        </button>
      </div>
    </div>
  );
}
