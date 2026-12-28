'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { CheckCircle2, XCircle, Loader2, AlertCircle, Lock, User } from 'lucide-react';
import { T, GoogleIcon, Shell, CollectiveHeader, InputField, PrimaryBtn, SecondaryBtn, ErrorBox, Divider } from './InvitationUi';

// ── Main page ─────────────────────────────────────────────────────────────────
export default function InvitationPage({ params }) {
  const [token, setToken]           = useState(null);
  const [invitation, setInvitation] = useState(null);
  const [pageState, setPageState]   = useState('loading');
  const [sessionEmail, setSessionEmail] = useState(null);
  const [name, setName]             = useState('');
  const [password, setPassword]     = useState('');
  const [password2, setPassword2]   = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError]   = useState('');
  const [pageError, setPageError]   = useState('');

  useEffect(() => { Promise.resolve(params).then(p => setToken(p.token)); }, [params]);

  const fetchInvitation = useCallback(async (tok) => {
    const supabase = createClient();
    const [invRes, { data: { session } }] = await Promise.all([
      fetch(`/api/invitations/${tok}`),
      supabase.auth.getSession(),
    ]);
    const data = await invRes.json();
    if (!invRes.ok) { setPageState('error'); setPageError(data.error || 'A meghívó nem található'); return; }

    const inv = data.invitation;
    const loggedEmail = session?.user?.email?.toLowerCase() ?? null;
    setInvitation(inv);
    setSessionEmail(loggedEmail);

    if (inv.status === 'retracted') { setPageState('retracted'); return; }
    if (inv.status === 'accepted')  { setPageState('done_accept'); return; }
    if (inv.status === 'declined')  { setPageState('done_decline'); return; }

    const isDeclineLink = new URLSearchParams(window.location.search).get('decline') === '1';
    if (isDeclineLink) {
      const res = await fetch(`/api/invitations/${tok}/decline`, { method: 'POST' });
      const body = await res.json();
      if (!res.ok) { setPageState('error'); setPageError(body.error); return; }
      setPageState('done_decline');
      return;
    }

    if (loggedEmail && loggedEmail === inv.email.toLowerCase()) {
      // Already authenticated with the right email — auto-accept and go straight to dashboard.
      // This covers: returning from Google OAuth, and already-logged-in users clicking the link.
      const accRes = await fetch(`/api/invitations/${tok}/accept`, { method: 'POST' });
      const accData = await accRes.json();
      if (!accRes.ok) { setPageState('error'); setPageError(accData.error || 'Elfogadás sikertelen'); return; }
      try { localStorage.removeItem('ws_tooltip_first'); sessionStorage.removeItem('ws_tooltip_dismissed'); } catch {}
      window.location.href = '/dashboard';
      return;
    } else if (inv.is_existing_user) setPageState('login');
    else setPageState('register');
  }, []);

  useEffect(() => { if (token) fetchInvitation(token); }, [token, fetchInvitation]);

  // Surface any OAuth error returned from /auth/callback (e.g. user_banned)
  useEffect(() => {
    const authError = new URLSearchParams(window.location.search).get('auth_error');
    if (!authError) return;
    if (authError === 'user_banned') {
      setFormError('Ezzel a fiókkal nem lehet belépni. Kérdés esetén írj nekünk: hello@okosszaki.hu.');
    } else {
      setFormError(`Hitelesítési hiba: ${authError}`);
    }
    // Remove the param so it doesn't persist on refresh
    const url = new URL(window.location.href);
    url.searchParams.delete('auth_error');
    window.history.replaceState({}, '', url.toString());
  }, []);

  const resetWsTooltip = () => {
    try { localStorage.removeItem('ws_tooltip_first'); sessionStorage.removeItem('ws_tooltip_dismissed'); } catch {}
  };

  const handleDecline = async () => {
    const res = await fetch(`/api/invitations/${token}/decline`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) { setPageError(data.error); return; }
    setPageState('done_decline');
  };

  const handleAcceptDirect = async () => {
    setSubmitting(true);
    const res = await fetch(`/api/invitations/${token}/accept`, { method: 'POST' });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) { setFormError(data.error); return; }
    resetWsTooltip();
    window.location.href = '/dashboard';
  };

  const handleGoogleLogin = async () => {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback?next=invitations/${token}` },
    });
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    const supabase = createClient();
    const { error: signInErr } = await supabase.auth.signInWithPassword({ email: invitation.email, password });
    if (signInErr) { setFormError('Hibás jelszó. Próbáld újra.'); setSubmitting(false); return; }
    const res = await fetch(`/api/invitations/${token}/accept`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) { setFormError(data.error); setSubmitting(false); return; }
    resetWsTooltip();
    window.location.href = '/dashboard';
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setFormError('');
    if (password !== password2)  { setFormError('A két jelszó nem egyezik.'); return; }
    if (password.length < 8)     { setFormError('A jelszó legalább 8 karakter legyen.'); return; }
    if (!/[A-Z]/.test(password)) { setFormError('Legyen benne legalább egy nagybetű.'); return; }
    if (!/[0-9]/.test(password)) { setFormError('Legyen benne legalább egy szám.'); return; }
    setSubmitting(true);
    try {
      // Register creates the account AND accepts the invitation atomically server-side.
      // This avoids the race where signInWithPassword cookies don't propagate before /accept.
      const regRes = await fetch(`/api/invitations/${token}/register`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), password }),
      });
      const regData = await regRes.json();
      if (!regRes.ok) {
        if (regData.error === 'RETRACTED') setPageState('retracted');
        else if (regData.error === 'ALREADY_EXISTS') { setFormError('Ez az e-mail cím már regisztrálva van. Kérjük, jelentkezz be.'); setPageState('login'); }
        else if (regData.error === 'ACCOUNT_DELETED') setFormError('Az ehhez a címhez tartozó fiókot törölték, ezért nem lehet újra regisztrálni. Kérdés esetén: hello@okosszaki.hu.');
        else setFormError(regData.error || 'Hiba a regisztráció során.');
        setSubmitting(false);
        return;
      }
      // Sign in — the invitation is already accepted above regardless of sign-in outcome.
      const supabase = createClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email: invitation.email, password });
      resetWsTooltip();
      if (signInErr) {
        // Registration succeeded and invitation was accepted. Sign-in failed (e.g. timing issue).
        // Show success page — user can click through to login manually.
        setPageState('done_accept');
        setSubmitting(false);
        return;
      }
      window.location.href = '/dashboard';
    } catch {
      setFormError('Hálózati hiba. Kérjük, próbáld újra.');
      setSubmitting(false);
    }
  };

  // ── Terminal states ───────────────────────────────────────────────────────

  if (pageState === 'loading') return (
    <Shell>
      <div style={{ padding: '3rem', textAlign: 'center' }}>
        <Loader2 size={30} color={T.navy} style={{ animation: 'spin 1s linear infinite' }} />
        <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
      </div>
    </Shell>
  );

  if (pageState === 'error') return (
    <Shell>
      <div style={{ padding: '2.5rem 2rem', textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: 18, background: '#FDECEC', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <AlertCircle size={28} color={T.red} />
        </div>
        <h2 style={{ margin: '0 0 8px', fontWeight: 800, color: T.ink, fontSize: '1.3rem', fontFamily: "'Bricolage Grotesque', sans-serif" }}>A meghívó nem található</h2>
        <p style={{ color: T.inkMute, fontSize: 14, lineHeight: 1.6, margin: 0 }}>{pageError}</p>
      </div>
    </Shell>
  );

  if (pageState === 'retracted') return (
    <Shell>
      <div style={{ padding: '2.5rem 2rem', textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: 18, background: '#FFF7E6', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <AlertCircle size={28} color="#B45309" />
        </div>
        <h2 style={{ margin: '0 0 8px', fontWeight: 800, color: T.ink, fontSize: '1.3rem', fontFamily: "'Bricolage Grotesque', sans-serif" }}>Ez a meghívó már nem érvényes</h2>
        <p style={{ color: T.inkMute, fontSize: 14, lineHeight: 1.7, margin: 0 }}>
          Kérjük, vedd fel a kapcsolatot azzal a személlyel, aki meghívott.
        </p>
      </div>
    </Shell>
  );

  if (pageState === 'done_accept') return (
    <Shell>
      <div style={{ padding: '2.5rem 2rem', textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: 18, background: T.greenBg, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <CheckCircle2 size={28} color={T.green} />
        </div>
        <h2 style={{ margin: '0 0 8px', fontWeight: 800, color: T.ink, fontSize: '1.3rem', fontFamily: "'Bricolage Grotesque', sans-serif" }}>Sikeresen csatlakoztál!</h2>
        <p style={{ color: T.inkMute, fontSize: 14, lineHeight: 1.6, margin: '0 0 24px' }}>
          Mostantól tagja vagy a(z) <strong style={{ color: T.ink }}>{invitation?.collective_name}</strong> kollektívának.
        </p>
        <a href="/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '14px 28px', background: T.navy, color: '#fff', borderRadius: 22, fontWeight: 800, fontSize: 15, textDecoration: 'none' }}>
          Ugrás az irányítópultra
        </a>
      </div>
    </Shell>
  );

  if (pageState === 'done_decline') return (
    <Shell>
      <div style={{ padding: '2.5rem 2rem', textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: 18, background: T.redBg, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <XCircle size={28} color={T.red} />
        </div>
        <h2 style={{ margin: '0 0 8px', fontWeight: 800, color: T.ink, fontSize: '1.3rem', fontFamily: "'Bricolage Grotesque', sans-serif" }}>Meghívó visszautasítva</h2>
        <p style={{ color: T.inkMute, fontSize: 14, lineHeight: 1.6, margin: 0 }}>
          Visszautasítottad a(z) <strong style={{ color: T.ink }}>{invitation?.collective_name}</strong> kollektíva meghívóját. A tulajdonos értesítést kapott.
        </p>
      </div>
    </Shell>
  );

  // ── Active states ─────────────────────────────────────────────────────────

  const body = { padding: '24px 28px' };

  // Already logged in with matching email
  if (pageState === 'accept_direct') return (
    <Shell>
      <CollectiveHeader invitation={invitation} />
      <div style={body}>
        <div style={{ background: T.blueBg, border: `1px solid #BFDBFE`, borderRadius: 12, padding: '12px 16px', marginBottom: 20, fontSize: 14, color: T.blue, lineHeight: 1.6 }}>
          Be vagy jelentkezve mint <strong>{sessionEmail}</strong>.
        </div>
        <ErrorBox message={formError} />
        <PrimaryBtn onClick={handleAcceptDirect} loading={submitting}>
          {!submitting && <CheckCircle2 size={17} />}
          {submitting ? 'Kérjük várj…' : 'Meghívó elfogadása'}
        </PrimaryBtn>
        <SecondaryBtn onClick={handleDecline}>
          <XCircle size={16} /> Visszautasítás
        </SecondaryBtn>
      </div>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </Shell>
  );

  // Existing user — login
  if (pageState === 'login') return (
    <Shell>
      <CollectiveHeader invitation={invitation} />
      <div style={body}>
        <p style={{ margin: '0 0 20px', fontSize: 14, color: T.inkMid, lineHeight: 1.7 }}>
          Van már OkosSzaki fiókod. Jelentkezz be a meghívó elfogadásához.
        </p>
        <button type="button" onClick={handleGoogleLogin} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, height: 48, border: `1.5px solid ${T.sandDark}`, borderRadius: 24, background: T.white, fontWeight: 700, fontSize: 15, color: T.ink, cursor: 'pointer', fontFamily: 'inherit', marginBottom: 4 }}>
          <GoogleIcon /> Google-lel folytatom
        </button>
        <Divider label="vagy jelszóval" />
        <ErrorBox message={formError} />
        <form onSubmit={handleLogin}>
          <InputField label="E-mail cím" type="email" value={invitation?.email || ''} readOnly />
          <InputField label="Jelszó" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" autoFocus icon={Lock} />
          <div style={{ marginTop: 20 }}>
            <PrimaryBtn type="submit" loading={submitting}>
              {!submitting && <CheckCircle2 size={17} />}
              {submitting ? 'Kérjük várj…' : 'Bejelentkezés és csatlakozás'}
            </PrimaryBtn>
          </div>
        </form>
      </div>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </Shell>
  );

  // New user — register
  return (
    <Shell>
      <CollectiveHeader invitation={invitation} />
      <div style={body}>
        <p style={{ margin: '0 0 16px', fontSize: 14, color: T.inkMid, lineHeight: 1.7 }}>
          <strong style={{ color: T.ink }}>OkosSzaki</strong> egy közös munkaterület projektek és csapatmunka kezelésére. Meghívtak, hogy együttdolgozzatok a <strong style={{ color: T.ink }}>{invitation?.collective_name}</strong> kollektívában.
        </p>

        {/* Free account note */}
        <div style={{ background: T.greenBg, borderRadius: 12, padding: '12px 16px', marginBottom: 20 }}>
          <p style={{ margin: '0 0 6px', fontWeight: 800, fontSize: 13, color: T.green }}>Ingyenes fiók — bankkártya nélkül</p>
          {['Részt vehetsz a közös projektekben', 'Bármikor válthatsz Prémiumra'].map(item => (
            <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#0A5C53', marginTop: 4 }}>
              <CheckCircle2 size={13} style={{ flexShrink: 0 }} />{item}
            </div>
          ))}
        </div>

        <button type="button" onClick={handleGoogleLogin} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, height: 48, border: `1.5px solid ${T.sandDark}`, borderRadius: 24, background: T.white, fontWeight: 700, fontSize: 15, color: T.ink, cursor: 'pointer', fontFamily: 'inherit', marginBottom: 4 }}>
          <GoogleIcon /> Google-lel regisztrálok
        </button>

        <Divider label="vagy e-mail és jelszó" />

        <ErrorBox message={formError} />
        <form onSubmit={handleRegister}>
          <InputField label="E-mail cím" type="email" value={invitation?.email || ''} readOnly />
          <InputField label="Teljes neved *" type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Kovács János" autoFocus icon={User} />
          <InputField label="Jelszó *" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="min. 8 karakter, nagybetű, szám" icon={Lock} />
          <InputField label="Jelszó megerősítése *" type="password" value={password2} onChange={e => setPassword2(e.target.value)} placeholder="••••••••" icon={Lock} />
          <div style={{ marginTop: 20 }}>
            <PrimaryBtn type="submit" loading={submitting}>
              {!submitting && <CheckCircle2 size={17} />}
              {submitting ? 'Kérjük várj…' : 'Fiók létrehozása és csatlakozás'}
            </PrimaryBtn>
          </div>
        </form>
      </div>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </Shell>
  );
}
