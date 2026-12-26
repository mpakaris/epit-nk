'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { BookUser, Calendar, CreditCard, LayoutTemplate, User, UsersRound } from 'lucide-react';
import { useApp } from '@/context/AppContext';

const TILES = [
  { path: '/ugyfelek',    label: 'clients',       icon: BookUser,       color: '#881337', demo: false },
  { path: '/kollektivak', label: 'myCollectives', icon: UsersRound,     color: '#1E3A8A' },
  { path: '/sablonok',    label: 'templates',     icon: LayoutTemplate, color: '#7C2D12' },
  { path: '/naptar',      label: 'calendar',      icon: Calendar,       color: '#2F5BFF', demo: false },
  { path: '/profil',      label: 'myProfile',     icon: User,           color: '#1C1A17', demo: false },
  { path: '/elofizetes',  label: 'subscription',  icon: CreditCard,     color: '#3B0764' },
];

// The same six places the phone's home screen leads to
export default function DashboardTiles() {
  const t = useTranslations('mobilePods');
  const { isDemoMode } = useApp();

  return (
    <nav className="dk-tiles">
      {TILES.filter(tile => !isDemoMode || tile.demo !== false).map(({ path, label, icon: Icon, color }) => (
        <Link key={path} href={`${isDemoMode ? '/demo' : ''}${path}`} className="dk-tile" style={{ '--tile': color }}>
          <Icon size={24} aria-hidden="true" />
          <span>{t(label)}</span>
        </Link>
      ))}
    </nav>
  );
}
