'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { BookUser, Calendar, CreditCard, LayoutTemplate, UsersRound } from 'lucide-react';
import { useApp } from '@/context/AppContext';

const TILES = [
  { path: '/ugyfelek',    label: 'clients',       icon: BookUser,       color: '#881337' },
  { path: '/kollektivak', label: 'myCollectives', icon: UsersRound,     color: '#1E3A8A' },
  { path: '/sablonok',    label: 'templates',     icon: LayoutTemplate, color: '#7C2D12' },
  { path: '/naptar',      label: 'calendar',      icon: Calendar,       color: '#2F5BFF' },
  { path: '/elofizetes',  label: 'subscription',  icon: CreditCard,     color: '#3B0764' },
];

// The places the phone's home screen leads to
export default function DashboardTiles() {
  const t = useTranslations('mobilePods');
  const {  } = useApp();

  return (
    <nav className="dk-tiles">
      {TILES.map(({ path, label, icon: Icon, color }) => (
        <Link key={path} href={`${''}${path}`} className="dk-tile" style={{ '--tile': color }}>
          <Icon size={24} aria-hidden="true" />
          <span>{t(label)}</span>
        </Link>
      ))}
    </nav>
  );
}
