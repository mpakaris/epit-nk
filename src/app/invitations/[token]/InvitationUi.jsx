'use client';

import { Users, Loader2, AlertCircle } from 'lucide-react';

// ── Design tokens (matches dk system) ────────────────────────────────────────
export const T = {
  sand:     '#EDEBE5',
  sandDark: '#D5D2C8',
  white:    '#FFFFFF',
  ink:      '#0E1116',
  inkMid:   '#3A3F4A',
  inkMute:  '#6B7080',
  navy:     '#1F2A3C',
  green:    '#0A6B5E',
  greenBg:  '#D4EDE9',
  red:      '#B71C1C',
  redBg:    '#FDECEC',
  blue:     '#1D4ED8',
  blueBg:   '#EFF6FF',
};

export function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
      <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z" fill="#34A853"/>
      <path d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
    </svg>
  );
}

// ── Shell wrapper ─────────────────────────────────────────────────────────────
export function Shell({ children }) {
  return (
    <div style={{
      minHeight: '100dvh',
      background: T.sand,
      fontFamily: "'Plus Jakarta Sans', Arial, sans-serif",
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '2rem 1rem',
    }}>
      {/* Logo */}
      <div style={{ marginBottom: 24, textAlign: 'center' }}>
        <span style={{
          fontFamily: "'Bricolage Grotesque', sans-serif",
          fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: T.ink,
        }}>
          okosszaki<span style={{ color: '#6F93FF' }}>.</span>
        </span>
      </div>

      {/* Card */}
      <div style={{
        maxWidth: 480, width: '100%',
        background: T.white,
        borderRadius: 24,
        boxShadow: 'inset 0 1px 0 #fff, 0 16px 48px -12px rgba(14,17,22,0.18), 0 4px 10px -4px rgba(14,17,22,0.08)',
        overflow: 'hidden',
      }}>
        {children}
      </div>
    </div>
  );
}

// ── Shared UI pieces ──────────────────────────────────────────────────────────
export function CollectiveHeader({ invitation }) {
  return (
    <div style={{ background: T.navy, padding: '24px 28px' }}>
      {/* Glow decoration */}
      <div style={{ position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', right: -80, top: -120, width: 280, height: 280, borderRadius: 140, background: 'rgba(255,255,255,0.06)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative' }}>
          <p style={{ margin: '0 0 6px', fontSize: 11, color: 'rgba(255,255,255,0.45)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Meghívta: <strong style={{ color: 'rgba(255,255,255,0.75)' }}>{invitation?.inviter_name}</strong>
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Users size={20} color="rgba(255,255,255,0.8)" aria-hidden="true" />
            </div>
            <h1 style={{ margin: 0, color: '#fff', fontSize: '1.35rem', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2, fontFamily: "'Bricolage Grotesque', sans-serif" }}>
              {invitation?.collective_name}
            </h1>
          </div>
        </div>
      </div>
    </div>
  );
}

export function InputField({ label, type = 'text', value, onChange, readOnly, placeholder, autoFocus, icon: Icon }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: T.inkMid, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {label}
      </label>
      <div style={{ position: 'relative' }}>
        {Icon && <Icon size={15} color={T.inkMute} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />}
        <input
          type={type}
          value={value}
          onChange={onChange}
          readOnly={readOnly}
          placeholder={placeholder}
          autoFocus={autoFocus}
          style={{
            width: '100%', boxSizing: 'border-box',
            padding: Icon ? '12px 14px 12px 38px' : '12px 14px',
            border: `1.5px solid ${readOnly ? T.sandDark : T.sandDark}`,
            borderRadius: 14, fontSize: 15, outline: 'none',
            background: readOnly ? T.sand : T.white,
            color: readOnly ? T.inkMute : T.ink,
            fontFamily: 'inherit',
            cursor: readOnly ? 'not-allowed' : 'text',
          }}
        />
      </div>
    </div>
  );
}

export function PrimaryBtn({ onClick, type = 'button', disabled, loading, children, color = T.green }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      style={{
        width: '100%', height: 52, border: 0, borderRadius: 26,
        background: loading || disabled ? T.sandDark : color,
        color: loading || disabled ? T.inkMute : '#fff',
        fontWeight: 800, fontSize: 16, cursor: loading || disabled ? 'default' : 'pointer',
        fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        transition: 'background 0.15s',
      }}
    >
      {loading && <Loader2 size={17} style={{ animation: 'spin 1s linear infinite' }} />}
      {children}
    </button>
  );
}

export function SecondaryBtn({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: '100%', height: 48, border: `1.5px solid ${T.sandDark}`, borderRadius: 24,
        background: T.white, color: T.red,
        fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10,
      }}
    >
      {children}
    </button>
  );
}

export function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <div style={{ background: '#FDECEC', border: `1px solid #FECACA`, color: T.red, padding: '10px 14px', borderRadius: 12, fontSize: 14, display: 'flex', gap: 8, marginBottom: 16, alignItems: 'flex-start' }}>
      <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /><span>{message}</span>
    </div>
  );
}

export function Divider({ label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0' }}>
      <div style={{ flex: 1, height: 1, background: T.sandDark }} />
      <span style={{ fontSize: 12, color: T.inkMute, fontWeight: 600 }}>{label}</span>
      <div style={{ flex: 1, height: 1, background: T.sandDark }} />
    </div>
  );
}
