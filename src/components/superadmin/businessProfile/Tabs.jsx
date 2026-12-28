'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [['/superadmin/business-profile', 'Businesses'], ['/superadmin/business-profile/new', 'New check']];

export default function Tabs() {
  const pathname = usePathname();
  return (
    <nav className="sa-bp-tabs" aria-label="Business profile">
      {TABS.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>{label}</Link>)}
    </nav>
  );
}
