'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const AREAS = [
  ['/superadmin', 'Today'],
  ['/superadmin/users', 'Users'],
  ['/superadmin/money', 'Money'],
  ['/superadmin/more', 'More'],
];

export async function signOut() {
  await createClient().auth.signOut({ scope: 'local' });
  window.location.replace('/login');
}

export default function ConsoleNav() {
  const pathname = usePathname();
  // Everything that is not one of the first three lives under More
  const active = AREAS.slice(0, 3).find(([href]) => (href === '/superadmin' ? pathname === href : pathname.startsWith(href)))?.[0] || '/superadmin/more';
  return (
    <nav className="sa-nav" aria-label="Console">
      <div className="sa-brand">okosszaki<span>.</span><small>Administration</small></div>
      {AREAS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={active === href ? 'page' : undefined}>{label}</Link>
      ))}
      <button type="button" className="sa-signout" onClick={signOut}>Sign out</button>
    </nav>
  );
}
