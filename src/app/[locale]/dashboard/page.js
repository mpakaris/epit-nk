import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { redirect } from 'next/navigation';
import { detectMobile } from '@/lib/detectMobile';
import DashboardDesktop from './desktop/DashboardDesktop';
import DashboardMobile from './mobile/DashboardMobile';
import PageSpinner from '@/components/PageSpinner';

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id, role, active_collective_id, display_name, locale, currency, subscription_tier')
    .eq('id', user.id)
    .single();

  if (!profile) redirect('/login');

  const isSuperAdmin = profile.role === 'superadmin';

  // The superadmin has no dashboard of their own
  if (isSuperAdmin) redirect('/superadmin');
  const collectiveId = profile.active_collective_id || null;
  const effectiveUserId = user.id;

  const currentUser = {
    id:                effectiveUserId,
    email:             user.email,
    display_name:      profile.display_name || user.email,
    role:              profile.role,
    locale:            profile.locale,
    currency:          profile.currency,
    subscription_tier: profile.subscription_tier,
  };

  const isMobile = await detectMobile();
  if (isMobile) {
    return <DashboardMobile currentUser={currentUser} />;
  }

  return <DashboardDesktop currentUser={currentUser} />;
}
