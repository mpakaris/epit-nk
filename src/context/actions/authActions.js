import { isViewing, exitView } from '@/lib/viewAsClient';

import { apiFetch } from '@/lib/apiFetch';
const auditPublic = (action, extras = {}) =>
  apiFetch('/api/audit/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...extras }),
  }).catch(() => {});

const auditLog = (action, extras = {}) => {
  apiFetch('/api/audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...extras }),
  }).catch(() => {});
};

function buildUser(authUser, profile) {
  return {
    id: authUser.id,
    email: authUser.email,
    display_name: profile?.display_name || authUser.email,
    role: profile?.role || 'user',
    active_collective_id: profile?.active_collective_id || null,
    must_change_password: profile?.must_change_password ?? false,
    is_subscription_premium: profile?.is_subscription_premium ?? false,
    subscription_tier: profile?.subscription_tier ?? 'free',
    trial_ends_at: profile?.trial_ends_at ?? null,
    default_tax_percent: profile?.default_tax_percent ?? 27,
  };
}

export function makeAuthActions({
  supabase, router, fetchProfile, refreshSupabaseData,
  setCurrentUser, setLoading, currentUser,
}) {
  const login = async (email, password, { noRedirect = false } = {}) => {
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        auditPublic('Login failed', { userName: email, details: { reason: error.message } });
        throw error;
      }

      const profile = await fetchProfile();
      const user = buildUser(data.user, profile);

      setCurrentUser(user);
      await refreshSupabaseData(user);

      auditPublic('Login success');

      if (!noRedirect) {
        if (user.must_change_password) {
          router.push('/change-password');
        } else if (user.role === 'superadmin') {
          router.push('/superadmin');
        } else {
          router.push('/dashboard');
        }
      }
      return user;
    } finally {
      setLoading(false);
    }
  };

  const loginWithOAuth = async (provider) => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
  };

  const registerWithEmail = async (name, email, password, gdprConsentedAt, { noRedirect = false } = {}) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: name, must_change_password: false, gdpr_consented_at: gdprConsentedAt },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) throw error;
    // Supabase ignores a sign-up for an address it knows. If that account was deleted, say so by mail.
    if (!data.session && data.user?.identities?.length === 0) {
      const locale = document.cookie.match(/NEXT_LOCALE=(\w+)/)?.[1] || 'hu';
      apiFetch('/api/auth/blocked-notice', { method: 'POST', quiet: true, body: JSON.stringify({ email, locale }) }).catch(() => {});
    }
    if (data.session) {
      const profile = await fetchProfile();
      const user = buildUser(data.user, profile);
      user.display_name = profile?.display_name || name;
      user.must_change_password = false;
      setCurrentUser(user);
      await refreshSupabaseData(user);
      if (!noRedirect) router.push('/dashboard');
    }
    return data;
  };

  const resetPasswordEmail = async (email) => {
    const res = await apiFetch('/api/auth/request-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || 'Hiba történt.');
    }
  };

  const logout = async () => {
    // Signing out while viewing means leaving the view, never signing the user out
    if (isViewing()) return exitView();
    // Logged while the session still exists; a slow answer must not hold up signing out
    await Promise.race([auditPublic('Logout'), new Promise(done => setTimeout(done, 1500))]);
    await supabase.auth.signOut().catch(() => {});
    setCurrentUser(null);
    router.push('/');
  };

  // `stay`: the settings screen shows its own confirmation; the forced and reset flows move on.
  const changePassword = async (newPassword, { stay = false } = {}) => {
    // Goes straight to Supabase from the browser, past the view-only guard
    if (isViewing()) throw new Error('View only: the password cannot be changed.');
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
      data: { must_change_password: false },
    });
    if (error) throw error;

    const res = await apiFetch('/api/auth/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ must_change_password: false }),
    });
    if (!res.ok) {
      const d = await res.json();
      throw new Error(d.error || 'Hiba a profil frissítésekor');
    }

    setCurrentUser(prev => ({ ...prev, must_change_password: false }));
    auditLog('Jelszó megváltoztatva');

    if (stay) return;
    if (currentUser?.role === 'superadmin') router.push('/superadmin');
    else router.push('/dashboard');
  };

  return { login, loginWithOAuth, registerWithEmail, resetPasswordEmail, logout, changePassword };
}
