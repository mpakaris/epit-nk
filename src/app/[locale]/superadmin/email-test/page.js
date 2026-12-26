'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { AlertModal } from '@/components/Modal';
import {
  Mail, ArrowLeft, Send, CheckCircle2, AlertCircle, Loader2,
  Monitor, Smartphone, RefreshCw, X, ChevronRight,
} from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

// Groups for section headers in the sidebar list
const GROUPS = ['Auth', 'Kollektíva', 'Dokumentum', 'Próbaidő'];

const GROUP_COLORS = {
  Auth:        '#dc2626',
  Kollektíva:  '#2563eb',
  Dokumentum:  '#0891b2',
  Próbaidő:    '#b45309',
};

// Template catalog — mirrors emailTestData.js TEMPLATE_CATALOG
const TEMPLATES = [
  { type: 'password_reset',       group: 'Auth',        color: '#dc2626', title: 'Jelszó visszaállítás',    desc: 'Jelszó-visszaállítási link' },
  { type: 'collective_invitation', group: 'Kollektíva',  color: '#2563eb', title: 'Meghívó',                 desc: 'Meghívó meglévő felhasználónak' },
  { type: 'invitation_accepted',   group: 'Kollektíva',  color: '#059669', title: 'Meghívó elfogadva',       desc: 'Értesítés a meghívónak' },
  { type: 'invitation_declined',   group: 'Kollektíva',  color: '#64748b', title: 'Meghívó visszautasítva',  desc: 'Értesítés a meghívónak' },
  { type: 'member_left',           group: 'Kollektíva',  color: '#d97706', title: 'Tag kilépett',            desc: 'Értesítés a tulajdonosnak' },
  { type: 'member_removed',        group: 'Kollektíva',  color: '#7c3aed', title: 'Tag eltávolítva',         desc: 'Értesítés az eltávolított tagnak' },
  { type: 'member_blocked',        group: 'Kollektíva',  color: '#0f172a', title: 'Tag kitiltva',            desc: 'Értesítés a kitiltott tagnak' },
  { type: 'member_unblocked',      group: 'Kollektíva',  color: '#16a34a', title: 'Kitiltás feloldva',       desc: 'Értesítés a tagnak' },
  { type: 'collective_created',    group: 'Kollektíva',  color: '#059669', title: 'Kollektíva létrehozva',   desc: 'Megerősítés a tulajdonosnak' },
  { type: 'collective_renamed',    group: 'Kollektíva',  color: '#2563eb', title: 'Kollektíva átnevezve',    desc: 'Értesítés a tagoknak' },
  { type: 'collective_deleted',    group: 'Kollektíva',  color: '#dc2626', title: 'Kollektíva megszűnt',     desc: 'Értesítés a tagoknak' },
  { type: 'offer_sent',            group: 'Dokumentum',  color: '#0891b2', title: 'Árajánlat elküldve',      desc: 'Árajánlat ügyféltől ügyfélig' },
  { type: 'invoice_sent',          group: 'Dokumentum',  color: '#6d28d9', title: 'Számla elküldve',         desc: 'Számla PDF-fel' },
  { type: 'portal_link_sent',      group: 'Dokumentum',  color: '#0369a1', title: 'Portál link',             desc: 'Ügyfélportál hozzáférés' },
  { type: 'trial_expiry_7',        group: 'Próbaidő',    color: '#b45309', title: 'Próbaidő – 7 nap',        desc: 'Figyelmeztetés 7 nappal előtte' },
  { type: 'trial_expiry_3',        group: 'Próbaidő',    color: '#b45309', title: 'Próbaidő – 3 nap',        desc: 'Figyelmeztetés 3 nappal előtte' },
  { type: 'trial_expiry_1',        group: 'Próbaidő',    color: '#dc2626', title: 'Próbaidő – 1 nap',        desc: 'Figyelmeztetés 1 nappal előtte' },
  { type: 'trial_expiry_0',        group: 'Próbaidő',    color: '#1f2a3c', title: 'Próbaidő lejárt',         desc: 'Értesítés a lejárat napján' },
];

const LOCALES = [
  { value: 'hu', label: 'HU' },
  { value: 'de', label: 'DE' },
  { value: 'en', label: 'EN' },
];

const DEVICE_WIDTHS = { desktop: 600, mobile: 390 };

export default function EmailTestPage() {
  const { isSuperAdmin, loading } = useApp();

  const [selected,    setSelected]    = useState(TEMPLATES[0]);
  const [locale,      setLocale]      = useState('hu');
  const [device,      setDevice]      = useState('desktop'); // 'desktop' | 'mobile'
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewSubj, setPreviewSubj] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const [to,          setTo]          = useState('');
  const [sendStatus,  setSendStatus]  = useState({}); // { [type]: { loading, ok, error } }
  const [alertModal,  setAlertModal]  = useState(null);

  const iframeRef = useRef(null);

  // Load preview whenever selected template or locale changes
  const loadPreview = useCallback(async (type, loc) => {
    setPreviewLoading(true);
    setPreviewHtml('');
    try {
      const res  = await apiFetch(`/api/superadmin/email/preview?type=${type}&locale=${loc}`);
      const data = await res.json();
      if (res.ok) { setPreviewHtml(data.html); setPreviewSubj(data.subject); }
      else setPreviewHtml(`<p style="color:red;padding:20px;">Hiba: ${data.error}</p>`);
    } catch (e) {
      setPreviewHtml(`<p style="color:red;padding:20px;">${e.message}</p>`);
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selected) loadPreview(selected.type, locale);
  }, [selected, locale, loadPreview]);

  const handleSend = async () => {
    if (!to.trim()) { setAlertModal({ message: 'Add meg a címzett e-mail címét!' }); return; }
    if (!selected) return;
    setSendStatus(prev => ({ ...prev, [selected.type]: { loading: true } }));
    try {
      const res  = await apiFetch('/api/superadmin/email/test', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ type: selected.type, to: to.trim(), locale }),
      });
      const data = await res.json();
      setSendStatus(prev => ({ ...prev, [selected.type]: res.ok ? { ok: true } : { error: data.error } }));
    } catch (err) {
      setSendStatus(prev => ({ ...prev, [selected.type]: { error: err.message } }));
    }
  };

  if (loading) return (
    <div className="container" style={{ paddingTop: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading…</div>
  );
  if (!isSuperAdmin) return (
    <div className="container" style={{ paddingTop: '2.5rem', textAlign: 'center' }}><h2 style={{ color: 'var(--danger)' }}>Access Denied</h2></div>
  );

  const iframeWidth = DEVICE_WIDTHS[device];
  const status = sendStatus[selected?.type];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>

      {/* ── Top bar ── */}
      <div style={{ flexShrink: 0, padding: '0.65rem 1.1rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', background: 'var(--bg-card)' }}>
        <Link href="/superadmin" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: 'var(--text-muted)', textDecoration: 'none', flexShrink: 0 }}>
          <ArrowLeft size={13} /> Superadmin
        </Link>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Mail size={15} color="var(--accent)" />
            <span style={{ fontWeight: 800, fontSize: '0.95rem' }}>Email Templates</span>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>— {TEMPLATES.length} sablon</span>
          </div>
        </div>

        {/* Recipient + locale + send */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input maxLength={LIMIT.email}
            type="email"
            className="form-control"
            placeholder="Teszt e-mail cím…"
            value={to}
            onChange={e => setTo(e.target.value)}
            style={{ width: 220, fontSize: '0.825rem' }}
          />
          <div style={{ display: 'flex', gap: 2 }}>
            {LOCALES.map(l => (
              <button
                key={l.value}
                type="button"
                onClick={() => setLocale(l.value)}
                style={{ padding: '0.3rem 0.6rem', borderRadius: 'var(--radius-md)', border: `1.5px solid ${locale === l.value ? 'var(--accent)' : 'var(--border)'}`, background: locale === l.value ? 'var(--accent)' : 'transparent', color: locale === l.value ? '#fff' : 'var(--text-secondary)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
              >
                {l.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSend}
            disabled={!selected || !!status?.loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}
          >
            {status?.loading ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            {status?.loading ? 'Küldés…' : 'Küldés'}
          </button>
        </div>

        {/* Send status */}
        {status && !status.loading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', padding: '0.3rem 0.65rem', borderRadius: 'var(--radius-md)', background: status.ok ? 'var(--success-bg)' : 'var(--danger-bg)', border: `1px solid ${status.ok ? 'var(--success-border)' : 'var(--danger-border)'}`, color: status.ok ? 'var(--success-text)' : 'var(--danger-text)', flexShrink: 0 }}>
            {status.ok
              ? <><CheckCircle2 size={13} /> Elküldve → {to}</>
              : <><AlertCircle size={13} /> {status.error}</>}
            <button type="button" onClick={() => setSendStatus(p => ({ ...p, [selected.type]: null }))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', display: 'flex', padding: 0, marginLeft: 2 }}><X size={12} /></button>
          </div>
        )}
      </div>

      {/* ── Main area: sidebar + preview ── */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* Template sidebar */}
        <div style={{ width: 280, flexShrink: 0, borderRight: '1px solid var(--border)', overflowY: 'auto', background: 'var(--bg-card)' }}>
          {GROUPS.map(group => {
            const items = TEMPLATES.filter(t => t.group === group);
            return (
              <div key={group}>
                <div style={{ padding: '0.55rem 1rem 0.3rem', fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: GROUP_COLORS[group] || 'var(--text-muted)' }}>
                  {group}
                </div>
                {items.map(tpl => {
                  const isActive = selected?.type === tpl.type;
                  const st = sendStatus[tpl.type];
                  return (
                    <button
                      key={tpl.type}
                      type="button"
                      onClick={() => { setSelected(tpl); setSendStatus(p => ({ ...p, [tpl.type]: null })); }}
                      style={{
                        width: '100%', display: 'flex', alignItems: 'center', gap: '0.65rem',
                        padding: '0.6rem 1rem', border: 'none', textAlign: 'left', cursor: 'pointer',
                        background: isActive ? 'var(--bg-subtle)' : 'transparent',
                        borderLeft: isActive ? `3px solid ${tpl.color}` : '3px solid transparent',
                        transition: 'background 0.1s',
                      }}
                    >
                      <div style={{ width: 28, height: 28, borderRadius: 8, background: tpl.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Mail size={13} color="#fff" />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '0.825rem', fontWeight: isActive ? 700 : 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {tpl.title}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {tpl.desc}
                        </div>
                      </div>
                      {st?.ok && <CheckCircle2 size={12} color="var(--success-text)" style={{ flexShrink: 0 }} />}
                      {st?.error && <AlertCircle size={12} color="var(--danger)" style={{ flexShrink: 0 }} />}
                      {isActive && <ChevronRight size={13} color="var(--text-muted)" style={{ flexShrink: 0 }} />}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Preview pane */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#e8e6e0' }}>

          {/* Preview toolbar */}
          <div style={{ flexShrink: 0, padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.65rem', background: 'var(--bg-card)', borderBottom: '1px solid var(--border)' }}>
            {/* Subject line */}
            <div style={{ flex: 1, minWidth: 0, fontSize: '0.825rem', color: 'var(--text-secondary)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {previewSubj ? `Tárgy: ${previewSubj}` : selected ? `${selected.title}` : ''}
            </div>

            {/* Device toggle */}
            <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setDevice('desktop')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.3rem 0.65rem', borderRadius: 'var(--radius-md)', border: `1.5px solid ${device === 'desktop' ? 'var(--accent)' : 'var(--border)'}`, background: device === 'desktop' ? 'var(--accent)' : 'transparent', color: device === 'desktop' ? '#fff' : 'var(--text-secondary)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
              >
                <Monitor size={13} /> Desktop
              </button>
              <button
                type="button"
                onClick={() => setDevice('mobile')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.3rem 0.65rem', borderRadius: 'var(--radius-md)', border: `1.5px solid ${device === 'mobile' ? 'var(--accent)' : 'var(--border)'}`, background: device === 'mobile' ? 'var(--accent)' : 'transparent', color: device === 'mobile' ? '#fff' : 'var(--text-secondary)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
              >
                <Smartphone size={13} /> Mobil
              </button>
            </div>

            {/* Reload */}
            <button
              type="button"
              onClick={() => selected && loadPreview(selected.type, locale)}
              disabled={previewLoading}
              style={{ display: 'inline-flex', alignItems: 'center', padding: '0.3rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)' }}
              title="Újratöltés"
            >
              <RefreshCw size={13} style={{ animation: previewLoading ? 'spin 1s linear infinite' : 'none' }} />
            </button>
          </div>

          {/* iframe preview */}
          <div style={{ flex: 1, overflow: 'auto', display: 'flex', justifyContent: 'center', padding: '24px 16px' }}>
            {previewLoading ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, gap: '0.5rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                <Loader2 size={18} className="animate-spin" /> Betöltés…
              </div>
            ) : (
              <div style={{
                width: iframeWidth,
                flexShrink: 0,
                borderRadius: device === 'mobile' ? 20 : 12,
                overflow: 'hidden',
                boxShadow: '0 4px 32px rgba(0,0,0,0.18)',
                background: '#fff',
                transition: 'width 0.25s ease',
                // Mobile device chrome
                ...(device === 'mobile' ? {
                  border: '8px solid #1a1a1a',
                  borderRadius: 32,
                } : {}),
              }}>
                {previewHtml && (
                  <iframe
                    ref={iframeRef}
                    srcDoc={previewHtml}
                    style={{ width: '100%', border: 'none', display: 'block', minHeight: 500 }}
                    onLoad={e => {
                      const doc = e.target.contentDocument;
                      if (doc) {
                        const h = doc.documentElement.scrollHeight;
                        e.target.style.height = `${Math.max(400, h)}px`;
                      }
                    }}
                    title="Email preview"
                    sandbox="allow-same-origin"
                  />
                )}
              </div>
            )}
          </div>

          {/* Mobile device width label */}
          {device === 'mobile' && (
            <div style={{ flexShrink: 0, padding: '0.3rem', textAlign: 'center', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              {iframeWidth}px · iPhone 14 Pro
            </div>
          )}
        </div>

      </div>

      <AlertModal isOpen={!!alertModal} onClose={() => setAlertModal(null)} message={alertModal?.message} />
    </div>
  );
}
