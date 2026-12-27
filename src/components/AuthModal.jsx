'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Mail, Lock, AlertCircle, X, User, ArrowLeft, Check } from 'lucide-react';
import { useScrollLock } from '@/hooks/useScrollLock';
import useMobile from '@/hooks/useMobile';
import { useLandingLocale } from '@/hooks/useLandingLocale';
import { AUTH_I18N } from '@/lib/landingI18n';
import { LIMIT } from '@/lib/textLimits';
import { authErrorText } from '@/lib/authErrors';

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
    <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
    <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
    <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
    <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
  </svg>
);

/**
 * Shared auth modal (login / register / forgot password).
 *
 * Props:
 *  onClose      — called when the user dismisses the modal
 *  initialView  — 'login' | 'register' (default 'login')
 *  onSuccess    — optional callback(data) called after successful auth
 *  initialEmail — pre-fill the email field
 */
export default function AuthModal({ onClose, initialView = 'login', onSuccess, initialEmail = '' }) {
  const { login, loginWithOAuth, registerWithEmail, resetPasswordEmail } = useApp();
  const [locale] = useLandingLocale();
  const T = AUTH_I18N[locale] || AUTH_I18N.hu;

  const [view, setView] = useState(initialView);
  useScrollLock(true); // only mounted while open
  const isMobile = useMobile(); // on a phone, focusing a field would open the keyboard over the sheet

  const [lEmail, setLEmail]       = useState(initialEmail);
  const [lPassword, setLPassword] = useState('');

  const [rName, setRName]           = useState('');
  const [rEmail, setREmail]         = useState(initialEmail);
  const [rPassword, setRPassword]   = useState('');
  const [rPassword2, setRPassword2] = useState('');
  const [rGdpr, setRGdpr]           = useState(false);
  const [rAszf, setRAszf]           = useState(false);

  const [fEmail, setFEmail] = useState('');
  const [fSent, setFSent]   = useState(false);

  const [error, setError]         = useState('');
  const [submitting, setSubmitting] = useState(false);

  const switchView = (v) => { setError(''); setView(v); };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(''); setSubmitting(true);
    try {
      const data = await login(lEmail, lPassword, { noRedirect: !!onSuccess });
      if (onSuccess) onSuccess(data);
    } catch (err) {
      setError(authErrorText(err, T, T.errLogin));
      setSubmitting(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    if (rPassword !== rPassword2)           { setError(T.errPwdMatch); return; }
    if (rPassword.length < 8)               { setError(T.errPwdLen); return; }
    if (!/[A-Z]/.test(rPassword))           { setError(T.errPwdUpper); return; }
    if (!/[0-9]/.test(rPassword))           { setError(T.errPwdNum); return; }
    if (!/[^A-Za-z0-9]/.test(rPassword))   { setError(T.errPwdSpec); return; }
    if (!rGdpr || !rAszf)                   { setError(T.errConsents); return; }
    setSubmitting(true);
    try {
      const data = await registerWithEmail(rName.trim(), rEmail.trim(), rPassword, new Date().toISOString(), { noRedirect: !!onSuccess });
      if (!data.session) { switchView('confirm'); setSubmitting(false); return; }
      if (onSuccess) onSuccess(data);
    } catch (err) {
      setError(authErrorText(err, T, T.errRegister));
      setSubmitting(false);
    }
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    setError(''); setSubmitting(true);
    try { await resetPasswordEmail(fEmail.trim()); setFSent(true); }
    catch (err) { setError(err.message || T.errForgot); }
    finally { setSubmitting(false); }
  };

  const handleGoogle = async () => {
    setError('');
    try { await loginWithOAuth('google'); }
    catch (err) { setError(authErrorText(err, T, T.errGoogle)); }
  };

  const LABEL_STYLE = {
    display: 'block', fontSize: 11, fontWeight: 700,
    color: 'rgba(14,17,22,0.45)', letterSpacing: '0.07em',
    textTransform: 'uppercase', marginBottom: 6,
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
  };

  const CTA_STYLE = (active) => ({
    width: '100%', height: 'var(--auth-cta, 56px)',
    background: active ? '#0E1116' : '#EFEDE6',
    color: active ? '#fff' : 'rgba(14,17,22,0.3)',
    fontWeight: 800, fontSize: 16,
    border: 'none', borderRadius: 30,
    cursor: active ? 'pointer' : 'not-allowed',
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    letterSpacing: '-0.01em', transition: 'background .2s, color .2s',
  });

  return (
    <>
      <style>{`
        .auth-overlay {
          position: fixed; inset: 0; z-index: 10001;
          background: rgba(13,15,19,0.55);
          backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
          display: flex; align-items: flex-end; justify-content: center;
        }
        .auth-sheet {
          background: #F5F5F5; width: 100%;
          border-radius: 32px 32px 0 0;
          box-shadow: 0 -2px 24px rgba(0,0,0,0.18);
          padding: 0 20px calc(28px + env(safe-area-inset-bottom));
          animation: auth-slide-up 0.32s cubic-bezier(0.32,1.1,0.6,1);
          max-height: 92svh; overflow-y: auto; overscroll-behavior: contain;
          font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
        }
        .auth-handle {
          width: 36px; height: 4px; border-radius: 2px;
          background: rgba(14,17,22,0.14); margin: 0 auto 16px;
        }
        /* the title and the close button stay while a long form scrolls under them */
        .auth-head {
          position: sticky; top: 0; z-index: 2; background: #F5F5F5;
          margin: 0 -20px; padding: 12px 20px 16px;
        }
        .auth-head-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        .auth-round {
          width: 44px; height: 44px; border: none; border-radius: 50%; flex-shrink: 0;
          background: rgba(14,17,22,0.08); cursor: pointer;
          display: flex; align-items: center; justify-content: center;
        }
        .auth-input::placeholder { font-size: 13.5px; }
        .auth-input {
          width: 100%; height: 50px;
          padding: 0 16px 0 44px;
          background: #fff; border: none; outline: none;
          border-radius: 14px; font-size: 15px;
          font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
          color: #0E1116; box-sizing: border-box;
          box-shadow: 0 1px 2px rgba(14,17,22,0.06), 0 0 0 1px rgba(14,17,22,0.08);
          -webkit-appearance: none; appearance: none;
          transition: box-shadow 0.15s;
        }
        .auth-input:focus {
          box-shadow: 0 1px 2px rgba(14,17,22,0.06), 0 0 0 2px #0E1116;
        }
        .auth-input-bare {
          width: 100%; height: 50px; padding: 0 16px;
          background: #fff; border: none; outline: none;
          border-radius: 14px; font-size: 15px;
          font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
          color: #0E1116; box-sizing: border-box;
          box-shadow: 0 1px 2px rgba(14,17,22,0.06), 0 0 0 1px rgba(14,17,22,0.08);
          -webkit-appearance: none; appearance: none;
          transition: box-shadow 0.15s;
        }
        .auth-input-bare:focus {
          box-shadow: 0 1px 2px rgba(14,17,22,0.06), 0 0 0 2px #0E1116;
        }
        .auth-divider {
          display: flex; align-items: center; gap: 12px; margin: 16px 0;
          color: rgba(14,17,22,0.3); font-size: 11px; font-weight: 700;
          letter-spacing: 0.07em; text-transform: uppercase;
        }
        .auth-divider::before, .auth-divider::after {
          content: ''; flex: 1; height: 1px; background: rgba(14,17,22,0.1);
        }
        .auth-social {
          width: 100%; height: 54px;
          display: flex; align-items: center; justify-content: center; gap: 10px;
          background: #fff; border: none; border-radius: 16px;
          font-size: 15px; font-weight: 700; color: #0E1116;
          cursor: pointer; font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
          box-shadow: 0 1px 2px rgba(14,17,22,0.06), 0 0 0 1px rgba(14,17,22,0.08);
          transition: box-shadow 0.15s; -webkit-tap-highlight-color: transparent;
        }
        .auth-social:hover {
          box-shadow: 0 2px 8px rgba(14,17,22,0.12), 0 0 0 1px rgba(14,17,22,0.1);
        }
        .auth-link {
          background: none; border: none; color: rgba(14,17,22,0.45);
          font-size: 13px; cursor: pointer;
          font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
          text-decoration: underline; text-underline-offset: 2px; padding: 0;
          transition: color 0.1s;
        }
        .auth-link:hover { color: #0E1116; }
        @media (min-width: 600px) {
          .auth-overlay { align-items: center; }
          .auth-sheet {
            border-radius: 24px; max-width: 440px;
            padding: 0 28px 28px;
            animation: auth-fade-scale 0.22s ease;
            box-shadow: inset 0 1px 0 rgba(255,255,255,0.8), 0 24px 56px rgba(0,0,0,0.3);
          }
          .auth-handle { display: none; }
          .auth-head { margin: 0 -28px; padding: 24px 28px 18px; }
          .auth-sheet { --auth-cta: 50px; }
          .auth-input, .auth-input-bare { height: 46px; }
          .auth-social { height: 48px; }
          .auth-divider { margin: 14px 0; }
        }
        @keyframes auth-slide-up { from { transform: translateY(100%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        @keyframes auth-fade-scale { from { opacity: 0; transform: scale(0.97); } to { opacity: 1; transform: scale(1); } }
        @media (prefers-reduced-motion: reduce) {
          .auth-sheet { animation: none !important; }
        }
      `}</style>

      <div className="auth-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="auth-sheet">
          <div className="auth-head">
            <div className="auth-handle" />

            {/* Header */}
            <div className="auth-head-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {view !== 'login' && view !== 'confirm' && (
                  <button
                    type="button"
                    className="auth-round"
                    aria-label={T.backToLogin}
                    onClick={() => switchView('login')}
                  >
                    <ArrowLeft size={16} color="#0E1116" />
                  </button>
                )}
                <div>
                  <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0E1116', letterSpacing: '-0.03em', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif" }}>
                    {T.titles[view]}
                  </h2>
                  <p style={{ fontSize: 13, color: 'rgba(14,17,22,0.4)', margin: '2px 0 0', fontWeight: 500 }}>{T.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                className="auth-round"
                aria-label={T.close}
                onClick={onClose}
              >
                <X size={16} color="#0E1116" />
              </button>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div style={{ background: 'rgba(220,38,38,0.07)', border: '1px solid rgba(220,38,38,0.18)', color: '#dc2626', padding: '10px 14px', borderRadius: 12, fontSize: 13, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, fontWeight: 600 }}>
              <AlertCircle size={14} style={{ flexShrink: 0 }} /><span>{error}</span>
            </div>
          )}

          {/* ── LOGIN ── */}
          {view === 'login' && (
            <>
              <button className="auth-social" onClick={handleGoogle}><GoogleIcon /> {T.google}</button>
              <div className="auth-divider">{T.or}</div>
              <form onSubmit={handleLogin}>
                <div style={{ marginBottom: 12 }}>
                  <label style={LABEL_STYLE}>{T.emailLabel}</label>
                  <div style={{ position: 'relative' }}>
                    <input maxLength={LIMIT.email} type="email" required autoFocus={!isMobile} placeholder={T.emailPh} value={lEmail} onChange={e => setLEmail(e.target.value)} className="auth-input" />
                    <Mail size={14} color="rgba(14,17,22,0.35)" style={{ position: 'absolute', left: 15, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  </div>
                </div>
                <div style={{ marginBottom: 8 }}>
                  <label style={LABEL_STYLE}>{T.passwordLabel}</label>
                  <div style={{ position: 'relative' }}>
                    <input type="password" required placeholder="••••••••" value={lPassword} onChange={e => setLPassword(e.target.value)} className="auth-input" />
                    <Lock size={14} color="rgba(14,17,22,0.35)" style={{ position: 'absolute', left: 15, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  </div>
                </div>
                <div style={{ textAlign: 'right', marginBottom: 20 }}>
                  <button type="button" className="auth-link" onClick={() => switchView('forgot')}>{T.forgotLink}</button>
                </div>
                <button type="submit" disabled={submitting} style={CTA_STYLE(!submitting)}>
                  {submitting ? T.loginBtnBusy : T.loginBtn}
                </button>
              </form>
              <p style={{ textAlign: 'center', fontSize: 13, color: 'rgba(14,17,22,0.4)', marginTop: 20, marginBottom: 0 }}>
                {T.noAccount}{' '}
                <button className="auth-link" style={{ color: '#0E1116', fontWeight: 700 }} onClick={() => switchView('register')}>{T.noAccountLink}</button>
              </p>
            </>
          )}

          {/* ── REGISTER ── */}
          {view === 'register' && (
            <>
              <button className="auth-social" onClick={handleGoogle}><GoogleIcon /> {T.google}</button>
              <div className="auth-divider">{T.or}</div>
              <form onSubmit={handleRegister}>
                <div style={{ marginBottom: 12 }}>
                  <label style={LABEL_STYLE}>{T.nameLabel}</label>
                  <div style={{ position: 'relative' }}>
                    <input maxLength={LIMIT.name} type="text" required autoFocus={!isMobile} placeholder={T.namePh} value={rName} onChange={e => setRName(e.target.value)} className="auth-input" />
                    <User size={14} color="rgba(14,17,22,0.35)" style={{ position: 'absolute', left: 15, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  </div>
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label style={LABEL_STYLE}>{T.emailLabel}</label>
                  <div style={{ position: 'relative' }}>
                    <input maxLength={LIMIT.email} type="email" required placeholder={T.emailPh} value={rEmail} onChange={e => setREmail(e.target.value)} className="auth-input" />
                    <Mail size={14} color="rgba(14,17,22,0.35)" style={{ position: 'absolute', left: 15, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  </div>
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label style={LABEL_STYLE}>{T.passwordLabel}</label>
                  <div style={{ position: 'relative' }}>
                    <input type="password" required placeholder={T.pwdPh} value={rPassword} onChange={e => setRPassword(e.target.value)} className="auth-input" />
                    <Lock size={14} color="rgba(14,17,22,0.35)" style={{ position: 'absolute', left: 15, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  </div>
                </div>
                <div style={{ marginBottom: 16 }}>
                  <label style={LABEL_STYLE}>{T.password2Label}</label>
                  <div style={{ position: 'relative' }}>
                    <input type="password" required placeholder={T.pwd2Ph} value={rPassword2} onChange={e => setRPassword2(e.target.value)} className="auth-input" />
                    <Lock size={14} color="rgba(14,17,22,0.35)" style={{ position: 'absolute', left: 15, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20, padding: '14px 16px', background: 'rgba(14,17,22,0.04)', borderRadius: 14 }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', fontSize: 13, color: '#0E1116', lineHeight: 1.5, fontWeight: 500 }}>
                    <input type="checkbox" checked={rGdpr} onChange={e => setRGdpr(e.target.checked)} style={{ marginTop: 2, flexShrink: 0, accentColor: '#0E1116' }} />
                    <span>{T.gdprText} <a href="/adatkezeles" target="_blank" style={{ color: '#0E1116', fontWeight: 700 }}>{T.gdprLink}</a>.</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', fontSize: 13, color: '#0E1116', lineHeight: 1.5, fontWeight: 500 }}>
                    <input type="checkbox" checked={rAszf} onChange={e => setRAszf(e.target.checked)} style={{ marginTop: 2, flexShrink: 0, accentColor: '#0E1116' }} />
                    <span>{T.aszfText} <a href="/aszf" target="_blank" style={{ color: '#0E1116', fontWeight: 700 }}>{T.aszfLink}</a>.</span>
                  </label>
                </div>
                {(() => {
                  const valid = rName.trim().length > 0 && rEmail.trim().length > 0
                    && rPassword.length >= 8 && /[A-Z]/.test(rPassword)
                    && /[0-9]/.test(rPassword) && /[^A-Za-z0-9]/.test(rPassword)
                    && rPassword === rPassword2 && rGdpr && rAszf;
                  return (
                    <button type="submit" disabled={submitting || !valid} style={CTA_STYLE(!submitting && valid)}>
                      {submitting ? T.registerBtnBusy : T.registerBtn}
                    </button>
                  );
                })()}
              </form>
              <p style={{ textAlign: 'center', fontSize: 13, color: 'rgba(14,17,22,0.4)', marginTop: 20, marginBottom: 0 }}>
                {T.hasAccount}{' '}
                <button className="auth-link" style={{ color: '#0E1116', fontWeight: 700 }} onClick={() => switchView('login')}>{T.hasAccountLink}</button>
              </p>
            </>
          )}

          {/* ── FORGOT ── */}
          {view === 'forgot' && !fSent && (
            <form onSubmit={handleForgot}>
              <p style={{ fontSize: 14, color: 'rgba(14,17,22,0.5)', marginBottom: 20, lineHeight: 1.6, fontWeight: 500 }}>
                {T.forgotDesc}
              </p>
              <div style={{ marginBottom: 20 }}>
                <label style={LABEL_STYLE}>{T.emailLabel}</label>
                <div style={{ position: 'relative' }}>
                  <input maxLength={LIMIT.email} type="email" required autoFocus={!isMobile} placeholder={T.emailPh} value={fEmail} onChange={e => setFEmail(e.target.value)} className="auth-input" />
                  <Mail size={14} color="rgba(14,17,22,0.35)" style={{ position: 'absolute', left: 15, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                </div>
              </div>
              <button type="submit" disabled={submitting} style={CTA_STYLE(!submitting)}>
                {submitting ? T.sendBtnBusy : T.sendBtn}
              </button>
            </form>
          )}

          {/* ── FORGOT SENT ── */}
          {view === 'forgot' && fSent && (
            <div style={{ textAlign: 'center', padding: '8px 0 4px' }}>
              <div style={{ width: 56, height: 56, background: 'rgba(10,127,114,0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                <Check size={24} color="#0A7F72" />
              </div>
              <h3 style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 800, color: '#0E1116', fontSize: '1.1rem', letterSpacing: '-0.02em', marginBottom: 8 }}>{T.sentTitle}</h3>
              <p style={{ fontSize: 14, color: 'rgba(14,17,22,0.5)', lineHeight: 1.6, fontWeight: 500 }}>{T.sentText}</p>
              <button className="auth-link" style={{ marginTop: 20, display: 'inline-block' }} onClick={() => switchView('login')}>{T.backToLogin}</button>
            </div>
          )}

          {/* ── CONFIRM EMAIL ── */}
          {view === 'confirm' && (
            <div style={{ textAlign: 'center', padding: '8px 0 4px' }}>
              <div style={{ width: 56, height: 56, background: 'rgba(10,127,114,0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                <Mail size={24} color="#0A7F72" />
              </div>
              <h3 style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 800, color: '#0E1116', fontSize: '1.1rem', letterSpacing: '-0.02em', marginBottom: 8 }}>{T.confirmTitle}</h3>
              <p style={{ fontSize: 14, color: 'rgba(14,17,22,0.5)', lineHeight: 1.6, fontWeight: 500 }}>{T.confirmText}</p>
              <button className="auth-link" style={{ marginTop: 20, display: 'inline-block' }} onClick={() => switchView('login')}>{T.backToLogin}</button>
            </div>
          )}

        </div>
      </div>
    </>
  );
}
