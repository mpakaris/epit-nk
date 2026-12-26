'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import NotificationsButton from '@/components/desktop/NotificationsButton';
import ProjectBoard from '@/components/desktop/ProjectBoard';
import { WorkspaceNotActivatedBanner, WorkspaceFrozenBanner } from '@/components/desktop/WorkspaceStatusBanners';
import WorkspacePodColumn from '@/components/desktop/dashboard/WorkspacePodColumn';
import DashboardNotices from '@/components/desktop/dashboard/DashboardNotices';
import DashboardWeek from '@/components/desktop/dashboard/DashboardWeek';
import DashboardTiles from '@/components/desktop/dashboard/DashboardTiles';
import NewMenu from '@/components/desktop/dashboard/NewMenu';
import useCardData from '@/hooks/useCardData';
import useWorkspaceCounts from '@/hooks/useWorkspaceCounts';
import '@/styles/dashboard-desktop.css';

export default function DashboardDesktop({ currentUser: initialUser }) {
  const t = useTranslations('dashboard');
  const tCommon = useTranslations('common');
  const tSidebar = useTranslations('sidebar');
  const { collectives = [], activeCollectiveId, currentUser, isDemoMode } = useApp();
  const cardData = useCardData();
  const counts = useWorkspaceCounts(cardData);
  const [appointmentsSaved, setAppointmentsSaved] = useState(0);

  const user = currentUser || initialUser;
  const prefix = isDemoMode ? '/demo' : '';
  const workspace = collectives.find(c => c.collective_id === activeCollectiveId);

  return (
    <div className="dk-db">
      <header className="dk-db-head">
        <Link href={`${prefix}/dashboard`} className="dk-db-logo" aria-label={tSidebar('nav.dashboard')}>O</Link>
        <h1 className="dk-db-title">{t('greeting', { name: user?.display_name?.split(' ')[0] || '' })}</h1>
        {user?.subscription_tier === 'trial' && (
          <Link href={`${prefix}/elofizetes`} className="dk-btn dk-db-trial">
            {tCommon('trialBannerKicker')} · {tCommon('trialBannerBtn')}
          </Link>
        )}
        <NotificationsButton />
        <NewMenu onAppointmentSaved={() => setAppointmentsSaved(n => n + 1)} />
      </header>

      <DashboardNotices />

      <div className="dk-db-cols">
        <WorkspacePodColumn counts={counts}>
          {workspace?.status === 'not_activated' ? <WorkspaceNotActivatedBanner /> : (
            <>
              {workspace?.status === 'frozen' && <WorkspaceFrozenBanner isOwner={workspace.role === 'owner'} />}
              <ProjectBoard key={activeCollectiveId || 'personal'} cardData={cardData} />
            </>
          )}
        </WorkspacePodColumn>
        <aside className="dk-db-side">
          <DashboardWeek reloadKey={appointmentsSaved} />
          <DashboardTiles />
        </aside>
      </div>
    </div>
  );
}
