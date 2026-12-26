'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Globe, Lock, UsersRound } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import AccountButtons from './AccountButtons';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';

const podVars = (c) => ({ '--pod': c.bg, '--pod-deep': c.deep, '--pod-fg': c.fg });
const initials = (m) => (m.display_name || m.email || '?').slice(0, 2).toUpperCase();

// One pod per workspace in a fixed order; the open one is joined to its content
export default function WorkspacePodColumn({ counts, children }) {
  const t = useTranslations('mobilePods');
  const router = useRouter();
  const { collectives = [], activeCollectiveId, setActiveContext, contextSwitching, isDemoMode } = useApp();

  const owned = collectives.filter(c => c.role === 'owner');
  const member = collectives.filter(c => c.role !== 'owner');
  const workspaces = [
    { id: null, name: t('personal'), sub: t('personalSub'), colors: PERSONAL_COLOR, members: [] },
    ...[...owned, ...member].map(c => ({
      id: c.collective_id,
      name: c.name,
      sub: c.role === 'owner' ? t('roleOwner') : t('roleContributor'),
      colors: podColor(c.color_slot ?? c.collective_id),
      members: c.members || [],
      blocked: c.status === 'not_activated' || c.status === 'frozen',
    })),
  ];
  const open = workspaces.find(w => w.id === (activeCollectiveId || null)) || workspaces[0];

  return (
    <div className={`dk-db-main${open === workspaces[0] ? ' dk-pods-first' : ''}`}>
      <div className="dk-pods-col">
        <div className="dk-pods" role="tablist" aria-orientation="vertical" aria-label={t('workspacesTitle')}>
          {workspaces.map(ws => (
            <button
              key={ws.id || 'personal'} type="button" role="tab" aria-selected={ws === open}
              className="dk-pods-tab" style={podVars(ws.colors)}
              onClick={() => ws !== open && setActiveContext(ws.id)}
            >
              <span className="dk-pods-icon">
                {ws.blocked || !ws.id ? <Lock size={19} aria-hidden="true" /> : <UsersRound size={20} aria-hidden="true" />}
              </span>
              <span className="dk-pods-text"><b>{ws.name}</b><span>{ws.sub}</span></span>
              <span className="dk-pods-count">{counts[ws.id || 'personal'] ?? ''}</span>
            </button>
          ))}
        </div>
        <AccountButtons />
      </div>

      <section className="dk-pod-open" role="tabpanel" aria-label={open.name} style={podVars(open.colors)}>
        <div className="dk-pod-head">
          <h2>{open.name}</h2>
          <div className="dk-pod-members">
            {open.members.slice(0, 3).map((m, i) => <span key={m.user_id || i}>{initials(m)}</span>)}
          </div>
          <button type="button" className="dk-btn" onClick={() => router.push(`${isDemoMode ? '/demo' : ''}/weboldalam`)}>
            <Globe size={18} aria-hidden="true" /> {t('myWebsite')}
          </button>
        </div>
        <div className={`dk-pod-body${contextSwitching ? ' dk-busy' : ''}`} aria-busy={contextSwitching}>
          {children}
        </div>
      </section>
    </div>
  );
}
