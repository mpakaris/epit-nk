'use client';

/**
 * C1 — Client list (mobile pods view)
 * Rose header (#B8456B), parchment body, pod-stack layout.
 */

import { useState, useMemo, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import useOnline from '@/hooks/useOnline';
import ClientDetailMobile from './ClientDetailMobile';
import { MobileWorkspaceNotActivatedBanner, MobileWorkspaceFrozenBanner } from '@/components/mobile/WorkspaceStatusBanners';
import { AlertModal } from '@/components/Modal';
import { LIMIT } from '@/lib/textLimits';

const CLIENTS_BG = '#B8456B';
const CLIENTS_DEEP = '#2A0F1A';
const CLIENTS_TINT = '#F8E4EC';
const CLIENTS_INK = '#8A2B4C';
const CARD_SHADOW = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.70), 0 3px 6px -2px rgba(0,0,0,0.30)';

// Deterministic avatar colour per client id
const AVATAR_COLORS = [
  ['#F8E4EC', '#8A2B4C'],
  ['#EDE7FB', '#4A2796'],
  ['#D9F2EE', '#0A5C53'],
  ['#E3E7EE', '#263248'],
  ['#FFF1E0', '#8A4200'],
];
function avatarColor(id = '') {
  const h = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 0);
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

function initials(name = '') {
  return name.split(' ').map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
}

function ClientSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {[0, 1, 2].map(i => (
        <div key={i} style={{ borderRadius: 26, background: 'rgba(255,255,255,0.08)', height: 88, animation: 'pulse 1.4s ease-in-out infinite' }} />
      ))}
      <style>{`@keyframes pulse { 0%,100%{opacity:.6} 50%{opacity:1} }`}</style>
    </div>
  );
}

function Badge({ bg, fg, children }) {
  return (
    <span style={{ height: 24, padding: '0 8px', borderRadius: 12, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4, background: bg, color: fg, flexShrink: 0, whiteSpace: 'nowrap' }}>
      {children}
    </span>
  );
}

const FIELD_INPUT = {
  width: '100%', boxSizing: 'border-box', height: 48, borderRadius: 14,
  border: 'none', background: '#fff', color: 'var(--m-ink)',
  padding: '0 14px', fontSize: 15, fontFamily: 'inherit', outline: 'none',
  boxShadow: 'inset 0 1px 0 #fff, 0 10px 24px -8px rgba(0,0,0,0.12), 0 2px 6px -1px rgba(0,0,0,0.07)',
};

function EField({ label, children, style }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, ...style }}>
      <label style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#5A5F68' }}>
        {label}
      </label>
      {children}
    </div>
  );
}

function CreateClientSheet({ clients, createClient, onClose, t }) {
  const [name, setName]       = useState('');
  const [company, setCompany] = useState('');
  const [taxNum, setTaxNum]   = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone]     = useState('');
  const [email, setEmail]     = useState('');
  const [notes, setNotes]     = useState('');
  const [gdpr, setGdpr]       = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [alertModal, setAlertModal] = useState(null);

  const canSubmit = name.trim() && gdpr && !submitting;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const emailTrimmed = email.trim().toLowerCase();
    if (emailTrimmed) {
      const dupe = clients.find(c => c.email?.toLowerCase() === emailTrimmed && !c.deleted_at);
      if (dupe) { setAlertModal({ message: t('newClientDuplicateEmail', { name: dupe.name }) }); return; }
    }
    setSubmitting(true);
    try {
      await createClient({
        name: name.trim(),
        company_name: company.trim() || null,
        tax_number: taxNum.trim() || null,
        address: address.trim(),
        phone: phone.trim(),
        email: emailTrimmed,
        notes: notes.trim(),
        gdprConsent: true,
      });
      onClose();
    } catch (err) {
      setAlertModal({ message: err.message || t('createError') });
      setSubmitting(false);
    }
  };

  return (
    <>
      <button onClick={onClose} aria-label={t('close')} style={{ position: 'fixed', inset: 0, zIndex: 59, background: 'rgba(0,0,0,0.5)', border: 0, cursor: 'default' }} />
      <div role="dialog" aria-label={t('newClient')} style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 60, maxHeight: '94dvh', borderRadius: '28px 28px 0 0', background: '#F5F5F5', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px 10px', flexShrink: 0, borderBottom: '1px solid rgba(0,0,0,0.07)' }}>
          <span aria-hidden style={{ width: 36, height: 4, borderRadius: 2, background: 'rgba(0,0,0,0.15)', margin: '0 auto 12px', display: 'block' }} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--m-ink)' }}>{t('newClient')}</span>
            <button onClick={onClose} aria-label={t('close')} style={{ width: 36, height: 36, borderRadius: 10, border: 0, background: '#E8E8E8', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>
        </div>

        <div style={{ overflowY: 'auto', flex: 1, padding: '14px 14px 110px' }}>
          <EField label={t('contactName')}>
            <input maxLength={LIMIT.name} type="text" value={name} onChange={e => setName(e.target.value)} placeholder={t('namePlaceholder')} autoFocus style={FIELD_INPUT} />
          </EField>

          <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
            <EField label={t('companyName')} style={{ flex: 1 }}>
              <input maxLength={LIMIT.name} type="text" value={company} onChange={e => setCompany(e.target.value)} placeholder={t('companyPlaceholder')} style={FIELD_INPUT} />
            </EField>
            <EField label={t('taxNumber')} style={{ flex: 1 }}>
              <input maxLength={LIMIT.code} type="text" value={taxNum} onChange={e => setTaxNum(e.target.value)} placeholder={t('taxNumberPlaceholder')} style={FIELD_INPUT} />
            </EField>
          </div>

          <EField label={t('address')} style={{ marginTop: 10 }}>
            <input maxLength={LIMIT.address} type="text" value={address} onChange={e => setAddress(e.target.value)} placeholder={t('addressPlaceholder')} style={FIELD_INPUT} />
          </EField>

          <EField label={t('phone')} style={{ marginTop: 10 }}>
            <input maxLength={LIMIT.phone} type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder={t('phonePlaceholder')} style={FIELD_INPUT} />
          </EField>

          <EField label={t('email')} style={{ marginTop: 10 }}>
            <input maxLength={LIMIT.email} type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={t('emailPlaceholder')} style={FIELD_INPUT} />
          </EField>

          <EField label={t('notes')} style={{ marginTop: 10 }}>
            <textarea maxLength={LIMIT.text} value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder={t('notesPlaceholder')} style={{ ...FIELD_INPUT, height: 'auto', paddingTop: 12, paddingBottom: 12, resize: 'none' }} />
          </EField>

          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: 16, marginTop: 12, background: gdpr ? '#E7F4EC' : '#fff', border: `1.5px solid ${gdpr ? '#86efac' : 'transparent'}`, cursor: 'pointer', boxShadow: gdpr ? 'none' : 'inset 0 1px 0 #fff, 0 10px 24px -8px rgba(0,0,0,0.12), 0 2px 6px -1px rgba(0,0,0,0.07)' }}>
            <input type="checkbox" checked={gdpr} onChange={e => setGdpr(e.target.checked)} style={{ marginTop: 2, flexShrink: 0, accentColor: CLIENTS_BG, width: 18, height: 18 }} />
            <span style={{ fontSize: 14, color: 'var(--m-ink)', lineHeight: 1.45 }}>
              {t('gdprConfirmText')} <span style={{ color: '#B71C1C', fontWeight: 700 }}>*</span>
            </span>
          </label>
        </div>

        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '14px 14px calc(env(safe-area-inset-bottom, 0px) + 14px)', background: 'linear-gradient(to top, #F5F5F5 70%, transparent)', flexShrink: 0 }}>
          <button onClick={handleSubmit} disabled={!canSubmit} style={{ width: '100%', height: 56, border: 0, borderRadius: 28, background: canSubmit ? CLIENTS_BG : '#C0BAB4', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canSubmit ? 'pointer' : 'default', transition: 'background .15s' }}>
            {submitting ? t('creating') : t('createClient')}
          </button>
        </div>

        <AlertModal isOpen={!!alertModal} onClose={() => setAlertModal(null)} message={alertModal?.message} />
      </div>
    </>
  );
}

function ClientCard({ client, quotes, projects, t, onTap }) {
  const clientQuotes = useMemo(() => quotes.filter(q => q.client_id === client.id), [quotes, client.id]);
  const projectSet = useMemo(() => {
    const qIds = new Set(clientQuotes.filter(q => q.project_id).map(q => q.project_id));
    return projects.filter(p => p.client_id === client.id || qIds.has(p.id));
  }, [projects, clientQuotes, client.id]);
  const shareCount = client.client_collective_shares?.length || 0;
  const [avBg, avFg] = avatarColor(client.id);

  return (
    <article
      style={{ borderRadius: 26, background: '#fff', boxShadow: CARD_SHADOW, overflow: 'hidden' }}
    >
      <button
        aria-label={`${client.name}`}
        onClick={onTap}
        style={{ width: '100%', boxSizing: 'border-box', padding: '14px 16px 12px', border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer', display: 'flex', gap: 12, alignItems: 'flex-start' }}
      >
        {/* Avatar */}
        <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 15, background: avBg, color: avFg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 700 }}>
          {initials(client.name)}
        </span>
        {/* Text */}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--m-ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {client.name}
          </span>
          {client.company_name && (
            <span style={{ fontSize: 13, fontWeight: 600, color: '#5A5F68', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {client.company_name}
            </span>
          )}
          {client.phone && !client.company_name && (
            <span style={{ fontSize: 13, fontWeight: 600, color: '#5A5F68' }}>{client.phone}</span>
          )}
          {/* Badges row */}
          <span style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
            {clientQuotes.length > 0 && (
              <Badge bg="#FFF1E0" fg="#8A4200">{t('quotesCount', { count: clientQuotes.length })}</Badge>
            )}
            {projectSet.length > 0 && (
              <Badge bg="#E7F4EC" fg="#14532D">{t('projectsCount', { count: projectSet.length })}</Badge>
            )}
            {client.discount_percent > 0 && (
              <Badge bg={CLIENTS_TINT} fg={CLIENTS_INK}>{client.discount_percent}%</Badge>
            )}
            {shareCount > 0 && (
              <Badge bg="#EDE7FB" fg="#4A2796">{t('collectivesCount', { count: shareCount })}</Badge>
            )}
          </span>
        </span>
        {/* Chevron */}
        <span style={{ flexShrink: 0, width: 32, height: 32, borderRadius: 10, background: '#F1F1F3', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 4 }} aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5A5F68" strokeWidth="2.4" strokeLinecap="round"><path d="M9 18l6-6-6-6" /></svg>
        </span>
      </button>
    </article>
  );
}

export default function ClientsListMobile() {
  const t = useTranslations('clients');
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOnline = useOnline();
  const { loading, dataReady, clients = [], quotes = [], projects = [], isDemoMode, collectives, activeCollectiveId, createClient } = useApp();
  const activeColl = (collectives || []).find(c => c.collective_id === activeCollectiveId);

  const navPrefix = isDemoMode ? '/demo' : '';

  const [q, setQ] = useState('');
  const [selectedClientId, setSelectedClientId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    if (searchParams.get('new') === '1') setShowCreate(true);
  }, [searchParams]);

  const list = useMemo(() => {
    if (!q) return clients;
    const lq = q.toLowerCase();
    return clients.filter(c =>
      c.name.toLowerCase().includes(lq) ||
      (c.email || '').toLowerCase().includes(lq) ||
      (c.phone || '').includes(lq)
    );
  }, [clients, q]);


  if (!dataReady) {
    return (
      <div className="pod-screen-dark m-screen-2 m-scroll" style={{ background: CLIENTS_DEEP }}>
        <div style={{ background: CLIENTS_BG, padding: 'calc(env(safe-area-inset-top) + 20px) 16px 24px', borderRadius: '0 0 32px 32px' }}>
          <div style={{ height: 32, borderRadius: 8, background: 'rgba(255,255,255,0.14)', marginBottom: 10, width: '50%' }} />
          <div style={{ height: 20, borderRadius: 6, background: 'rgba(255,255,255,0.1)', width: '70%' }} />
        </div>
        <div style={{ padding: '20px 16px' }}>
          <ClientSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div className="pod-screen-dark m-screen-2 m-scroll" style={{ background: CLIENTS_DEEP }}>

      {/* ── Workspace status banners ── */}
      {activeColl?.status === 'not_activated' && (
        <div style={{ padding: '0 16px 10px' }}><MobileWorkspaceNotActivatedBanner /></div>
      )}
      {activeColl?.status === 'frozen' && (
        <div style={{ padding: '0 16px 10px' }}><MobileWorkspaceFrozenBanner isOwner={activeColl?.role === 'owner'} /></div>
      )}

      {/* ── Offline banner ── */}
      {!isOnline && (
        <div role="alert" style={{ position: 'fixed', top: 56, left: 0, right: 0, zIndex: 50, background: '#B71C1C', color: '#fff', padding: '10px 16px', fontSize: 13, fontWeight: 700, textAlign: 'center' }}>
          {t('offlineBanner')}
        </div>
      )}

      {/* ── Header ── */}
      <header style={{ background: CLIENTS_BG, padding: 'max(20px, env(safe-area-inset-top)) 16px 20px', borderRadius: '0 0 32px 32px', position: 'relative', overflow: 'hidden' }}>
        <span aria-hidden style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.08)' }} />
        {/* Top row: back + new */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <button onClick={() => router.push(`${navPrefix}/dashboard`)} aria-label={t('back')} style={{ width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M15 6l-6 6 6 6" /></svg>
          </button>
        </div>
        {/* Title */}
        <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1, color: '#fff' }}>
          {t('pageTitle')}
        </h1>
        {/* Search */}
        <div style={{ position: 'relative', marginTop: 14 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2" strokeLinecap="round" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} aria-hidden><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.35-4.35" /></svg>
          <input maxLength={LIMIT.search}
            type="search"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder={t('mobileSearchPlaceholder')}
            aria-label={t('mobileSearchPlaceholder')}
            className="clients-search"
            style={{ width: '100%', boxSizing: 'border-box', height: 44, borderRadius: 22, border: 0, background: 'rgba(255,255,255,0.14)', color: '#fff', paddingLeft: 40, paddingRight: 16, fontSize: 15, fontWeight: 500, outline: 'none' }}
          />
          <style>{`.clients-search::placeholder { color: rgba(255,255,255,0.65); }`}</style>
        </div>
      </header>

      {/* ── List body ── */}
      <div style={{ padding: '16px 16px 180px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {list.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'rgba(255,255,255,0.65)', fontSize: 15, fontWeight: 600 }}>
            {q ? t('noResults') : t('emptyMine')}
            {!q && (
              <div style={{ marginTop: 16 }}>
                <button onClick={() => setShowCreate(true)} style={{ height: 52, padding: '0 24px', borderRadius: 26, border: 0, background: CLIENTS_BG, color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                  {t('new')}
                </button>
              </div>
            )}
          </div>
        ) : (
          list.map(client => (
            <ClientCard
              key={client.id}
              client={client}
              quotes={quotes}
              projects={projects}
              t={t}
              onTap={() => setSelectedClientId(client.id)}
            />
          ))
        )}
      </div>


      {/* ── Client detail overlay ── */}
      {selectedClientId && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, overflowY: 'auto', background: CLIENTS_DEEP }}>
          <ClientDetailMobile clientId={selectedClientId} onClose={() => setSelectedClientId(null)} />
        </div>
      )}

      {/* ── Create client sheet ── */}
      {showCreate && (
        <CreateClientSheet
          clients={clients}
          createClient={createClient}
          onClose={() => setShowCreate(false)}
          t={t}
        />
      )}
    </div>
  );
}
