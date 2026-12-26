'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, ArrowRight, RotateCcw } from 'lucide-react';
import { PORTAL_I18N } from '@/lib/landingI18n';
import { useLandingLocale } from '@/hooks/useLandingLocale';
import { LIMIT } from '@/lib/textLimits';

const SAND         = '#EDEBE5';
const INK          = '#0E1116';
const OFFER_COLOR  = '#6D3FD1';
const FONT         = "'Plus Jakarta Sans', system-ui, sans-serif";
const HEADING_FONT = "'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif";
const PORTAL_EMAIL_KEY = 'portal_email';

function PortalLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefillEmail = searchParams.get('email') || (typeof window !== 'undefined' ? (localStorage.getItem(PORTAL_EMAIL_KEY) || '') : '');
  const langParam = searchParams.get('lang') || '';
  const [locale, setLocale] = useLandingLocale();
  const i = PORTAL_I18N[locale] || PORTAL_I18N.hu;

  const [step, setStep]         = useState('email');
  const [email, setEmail]       = useState(prefillEmail);
  const [code, setCode]         = useState('');
  const [loading, setLoading]   = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError]       = useState('');
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef(null);

  useEffect(() => {
    if (['hu', 'de', 'en'].includes(langParam)) setLocale(langParam);
  }, [langParam]);

  useEffect(() => {
    fetch('/api/portal/session')
      .then(r => r.ok ? router.replace('/portal/dashboard') : setChecking(false))
      .catch(() => setChecking(false));
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown(c => c - 1), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const sendOtp = async (e) => {
    e?.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return;
    setLoading(true); setError('');
    try {
      const res = await fetch('/api/portal/otp/request', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed, lang: locale }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || i.errGeneric);
      localStorage.setItem(PORTAL_EMAIL_KEY, trimmed);
      setStep('otp'); setCooldown(60);
      setTimeout(() => codeRef.current?.focus(), 100);
    } catch (err) {
      setError(err.message || i.errGeneric);
    } finally { setLoading(false); }
  };

  const verifyOtp = async (e) => {
    e?.preventDefault();
    if (code.trim().length !== 6) return;
    setLoading(true); setError('');
    try {
      const res = await fetch('/api/portal/otp/verify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code: code.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || i.errInvalidOtp);
      router.replace('/portal/dashboard');
    } catch (err) {
      setError(err.message || i.errInvalidOtp);
    } finally { setLoading(false); }
  };

  if (checking) return null;

  const inputBase = {
    width: '100%', boxSizing: 'border-box',
    border: `1.5px solid ${error ? '#fca5a5' : '#DDD9D0'}`,
    borderRadius: 16, padding: '14px 16px',
    fontSize: '1rem', outline: 'none',
    fontFamily: FONT, background: '#FAFAF8', color: INK,
    WebkitAppearance: 'none', appearance: 'none',
  };

  const btnActive = (active) => ({
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    width: '100%', padding: '14px 20px',
    background: active ? OFFER_COLOR : '#DDD9D0',
    color: active ? '#fff' : '#94a3b8',
    border: 'none', borderRadius: 30,
    fontSize: '1rem', fontWeight: 800, letterSpacing: '-0.01em',
    cursor: active ? 'pointer' : 'not-allowed',
    fontFamily: FONT,
  });

  return (
    <div style={{
      minHeight: '100vh', background: SAND,
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '24px 16px',
      fontFamily: FONT, WebkitFontSmoothing: 'antialiased',
    }}>
      {/* Logo */}
      <div style={{ marginBottom: 32, textAlign: 'center' }}>
        <span style={{ fontFamily: HEADING_FONT, fontSize: 38, fontWeight: 800, color: INK, letterSpacing: '-0.03em' }}>
          okosszaki<span style={{ color: '#6F93FF' }}>.</span>
        </span>
      </div>

      {/* Card */}
      <div style={{
        width: '100%', maxWidth: 400,
        background: '#fff', borderRadius: 28,
        boxShadow: 'inset 0 1px 0 #fff, 0 20px 48px -12px rgba(0,0,0,0.16), 0 4px 10px -2px rgba(0,0,0,0.08)',
        padding: '28px 24px 32px',
      }}>
        <div style={{ marginBottom: 24 }}>
          <h1 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 800, color: INK, fontFamily: HEADING_FONT, letterSpacing: '-0.02em' }}>
            {step === 'email' ? i.title : i.otpLabel}
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: '#5A5F68', lineHeight: 1.5 }}>
            {step === 'email' ? i.emailStepSubtitle : `${i.otpStepSubtitle} ${email}`}
          </p>
        </div>

        {step === 'email' ? (
          <form onSubmit={sendOtp} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: INK, marginBottom: 8 }}>
                {i.emailLabel}
              </label>
              <input maxLength={LIMIT.email}
                type="email" autoFocus required value={email}
                onChange={e => { setEmail(e.target.value); setError(''); }}
                placeholder={i.emailPh}
                style={inputBase}
              />
            </div>
            {error && <p style={{ margin: 0, fontSize: 13, color: '#dc2626' }}>{error}</p>}
            <button type="submit" disabled={loading || !email.trim()} style={btnActive(!!email.trim() && !loading)}>
              {loading
                ? <><Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> {i.sendingBtn}</>
                : <>{i.sendCodeBtn} <ArrowRight size={16} /></>}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: INK, marginBottom: 8 }}>
                {i.otpLabel}
              </label>
              <input
                ref={codeRef} type="text" inputMode="numeric" maxLength={6} required
                value={code}
                onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                placeholder="123456"
                style={{ ...inputBase, fontSize: '1.6rem', letterSpacing: '0.3em', textAlign: 'center', fontFamily: 'monospace' }}
              />
              <p style={{ margin: '8px 0 0', fontSize: 13, color: '#5A5F68' }}>{i.otpHint}</p>
            </div>
            {error && <p style={{ margin: 0, fontSize: 13, color: '#dc2626' }}>{error}</p>}
            <button type="submit" disabled={loading || code.trim().length !== 6} style={btnActive(code.trim().length === 6 && !loading)}>
              {loading
                ? <><Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> {i.loggingIn}</>
                : <>{i.loginBtn} <ArrowRight size={16} /></>}
            </button>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button type="button" onClick={() => { setStep('email'); setCode(''); setError(''); }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, color: '#5A5F68', fontFamily: FONT, padding: 0 }}>
                {i.backEmail}
              </button>
              <button type="button" onClick={cooldown > 0 ? undefined : sendOtp} disabled={cooldown > 0 || loading}
                style={{ background: 'none', border: 'none', cursor: cooldown > 0 ? 'default' : 'pointer', fontSize: 13, color: cooldown > 0 ? '#94a3b8' : OFFER_COLOR, fontFamily: FONT, padding: 0, display: 'flex', alignItems: 'center', gap: 4 }}>
                <RotateCcw size={12} />
                {cooldown > 0 ? i.resendCooldown.replace('{s}', cooldown) : i.resendBtn}
              </button>
            </div>
          </form>
        )}
      </div>

      <p style={{ marginTop: 24, fontSize: 13, color: '#8A8E96', textAlign: 'center' }}>
        {i.noRegNote}
      </p>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default function PortalLoginPage() {
  return <Suspense><PortalLoginForm /></Suspense>;
}
