'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from '@/navigation';
import { useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { useCollectives } from '@/hooks/useCollectives';
import { useTranslations, useLocale } from 'next-intl';
import { PRICE_EUR, planPrice, withHuf, formatEur } from '@/lib/prices';
import { Check, Zap, Star, Building2, Clock, AlertCircle, CheckCircle2, X, Loader2 } from 'lucide-react';
import { isEffectivePremium, getEffectiveTier } from '@/lib/subscriptionLimits';
import { paidPlan } from '@/lib/planButtons';
import { createCollective } from '@/lib/collectivesService';
import { podColor } from '@/lib/podColor';
import Sheet from '@/components/mobile/Sheet';
import SubscriptionSuccessSheet from '@/components/SubscriptionSuccessSheet';
import { SubscriptionCanceledSheet, SubscriptionResumedSheet } from '@/components/SubscriptionStatusSheets';
import { formatDate } from '@/lib/constants';
import { MenuSheet } from '@/components/mobile/pods/Sheets';

const HEADER  = '#B45309';
const DEEP    = '#120A00';
const CARD_SH = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,.70), 0 3px 6px -2px rgba(0,0,0,.30)';

const ChevL = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 6l-6 6 6 6" />
  </svg>
);
const CheckSvg = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10"/></svg>;
const SpinSvg  = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'epspin 1s linear infinite' }}><path d="M21 12a9 9 0 1 1-18 0"/></svg>;


function SecLabel({ children }) {
  return <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#8A8F98', paddingTop: 4 }}>{children}</span>;
}

// ── Plan card (upgrade options) ──────────────────────────────────────────────
function PlanCard({ plan, isCurrent, currentLabel, isOpen, onToggle, isLoading, onAction, lockedBanner, t }) {
  const Icon = plan.icon;
  const colorAlpha = plan.color.startsWith('#') ? `${plan.color}22` : 'rgba(37,99,235,0.1)';
  const resolvedColor = plan.color.startsWith('var(') ? '#2563eb' : plan.color;

  return (
    <div style={{ background: '#fff', borderRadius: 26, boxShadow: CARD_SH, overflow: 'hidden', border: `2px solid ${isOpen ? resolvedColor : 'transparent'}`, transition: 'border-color 0.2s' }}>
      <button type="button" onClick={onToggle} style={{ width: '100%', border: 0, background: 'transparent', cursor: 'pointer', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left' }}>
        <div style={{ width: 40, height: 40, borderRadius: 13, flexShrink: 0, background: colorAlpha, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={19} color={resolvedColor} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 800, fontSize: 16, color: '#0E1116' }}>{plan.name}</span>
            {isCurrent && <span style={{ fontSize: '0.6rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', padding: '2px 8px', borderRadius: 999, background: resolvedColor, color: '#fff', whiteSpace: 'nowrap', flexShrink: 0 }}>{currentLabel || t('currentPlan')}</span>}
          </div>
          <div style={{ fontSize: 13, color: '#5A5F68', marginTop: 1 }}>
            <span style={{ fontWeight: 800, color: '#0E1116' }}>{plan.price}</span>
            <span style={{ marginLeft: 4 }}>{plan.priceNote}</span>
          </div>
        </div>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={isOpen ? resolvedColor : '#8A8F98'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transition: 'transform 0.22s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {isOpen && (
        <div style={{ padding: '0 16px 18px' }}>
          {plan.note && <p style={{ fontSize: 12, color: '#5A5F68', margin: '0 0 12px' }}>{plan.note}</p>}
          <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {plan.features.map(f => {
              const text = typeof f === 'string' ? f : f.text;
              const hi   = typeof f === 'object' && f.highlight;
              return (
                <li key={text} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 14, ...(hi ? { background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '6px 10px', color: '#15803d', fontWeight: 600 } : { color: '#3A3F47' }) }}>
                  <Check size={14} color={hi ? '#16a34a' : '#14532D'} style={{ flexShrink: 0, marginTop: 2 }} />{text}
                </li>
              );
            })}
          </ul>
          {lockedBanner && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', borderRadius: 14, background: '#FFF7ED', border: '1px solid #FED7AA', marginBottom: plan.cta ? 10 : 0 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C2410C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }}><path d="M6 11h12v9H6zM9 11V8a3 3 0 016 0v3"/></svg>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#9A3412', lineHeight: 1.45 }}>{lockedBanner}</span>
            </div>
          )}
          {plan.cta && !plan.noCta && !lockedBanner && (
            <button type="button" disabled={isCurrent || isLoading} onClick={onAction} style={{ width: '100%', height: 52, border: 0, borderRadius: 26, fontWeight: 700, fontSize: 15, cursor: isCurrent || isLoading ? 'default' : 'pointer', background: isCurrent ? '#F1F1F3' : resolvedColor, color: isCurrent ? '#8A8F98' : '#fff', opacity: isLoading ? 0.7 : 1, transition: 'opacity 0.15s' }}>
              {isCurrent ? t('currentPlan') : isLoading ? t('redirecting') : plan.cta}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────
export default function ElofizetesPageMobile() {
  const { currentUser, refreshSupabaseData, refreshCurrentUser, logout, isDemoMode, collectives: appCollectives } = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const t  = useTranslations('subscription');
  const tp = useTranslations('profile');
  const tc = useTranslations('common');
  const tk = useTranslations('collectives');
  const locale = useLocale();
  const { collectives: fullCollectives, refresh: refreshCollectives } = useCollectives();

  // ── Checkout state ────────────────────────────────────────────────────────
  const [loadingPlan,       setLoadingPlan]       = useState(null);
  const [upgradeOpen,       setUpgradeOpen]       = useState(false);
  const [upgrading,         setUpgrading]         = useState(false);
  const [checkoutError,     setCheckoutError]     = useState('');
  const [activationBanner,  setActivationBanner]  = useState(null);
  const [menuOpen,          setMenuOpen]          = useState(false);
  const [checkoutIframeUrl, setCheckoutIframeUrl] = useState(null);
  const [openPlan,          setOpenPlan]          = useState('my_subscription'); // My Subscription open by default
  const checkoutPollRef  = useRef(null);
  const webhookPollRef   = useRef(null);
  const checkoutTimeout  = useRef(null);

  // ── Subscription management state (single source of truth) ───────────────
  const [premiumSubId,             setPremiumSubId]             = useState(null);
  const [premiumSubStarted,        setPremiumSubStarted]        = useState(null);
  const [premiumBillingCycles,     setPremiumBillingCycles]     = useState(null);
  const [premiumIsScheduledCancel, setPremiumIsScheduledCancel] = useState(false);
  const [premiumCancelAt,          setPremiumCancelAt]          = useState(null);
  const [premiumRenewalAt,         setPremiumRenewalAt]         = useState(null);
  const [subDetailLoading,         setSubDetailLoading]         = useState(false);
  const [subHistory,               setSubHistory]               = useState(null);
  const [subHistoryLoading,        setSubHistoryLoading]        = useState(false);
  const [collectiveSubs,           setCollectiveSubs]           = useState([]);
  const [subSheet,                 setSubSheet]                 = useState(null);
  const [subOkData,                setSubOkData]                = useState(null);
  const [subBusy,                  setSubBusy]                  = useState(false);
  const [canceledSheet,            setCanceledSheet]            = useState(null); // { accessUntil }
  const [resumedSheet,             setResumedSheet]             = useState(false);
  const [subAlertMsg,              setSubAlertMsg]              = useState('');
  const [subReloadKey,             setSubReloadKey]             = useState(0);

  // ── Create collective state ──────────────────────────────────────────────
  const [createColOpen,  setCreateColOpen]  = useState(false);
  const [createColName,  setCreateColName]  = useState('');
  const [creatingCol,    setCreatingCol]    = useState(false);
  const [createColError, setCreateColError] = useState('');

  // ── Collective management state ──────────────────────────────────────────
  const [activateSheet,          setActivateSheet]          = useState(null); // { id, name }
  const [activateTier,           setActivateTier]           = useState(null);
  const [activatingCollective,   setActivatingCollective]   = useState(false);
  const collectiveCheckoutPollRef = useRef(null);
  const collectiveWebhookPollRef  = useRef(null);
  const collectiveCheckoutTimeout = useRef(null);
  const [changePlanSheet,        setChangePlanSheet]        = useState(null); // { id, name, tier }
  const [changePlanTier,         setChangePlanTier]         = useState(null);
  const [changingPlan,           setChangingPlan]           = useState(false);
  const [changePlanConfirm,      setChangePlanConfirm]      = useState(false);
  const [changePlanError,        setChangePlanError]        = useState('');
  const [cancelColSheet,         setCancelColSheet]         = useState(null); // { id, name, creem_subscription_id }
  const [expandedColId,          setExpandedColId]          = useState(null);
  const [cancelColBusy,          setCancelColBusy]          = useState(false);

  // ── Auto-open activation sheet from ?activate=<id> ───────────────────────
  useEffect(() => {
    const activateId = searchParams?.get('activate');
    if (!activateId || !appCollectives?.length) return;
    const col = appCollectives.find(c => c.collective_id === activateId);
    if (col && col.status === 'not_activated') {
      setActivateSheet({ id: col.collective_id, name: col.name });
      setActivateTier(null);
    }
  }, [searchParams, appCollectives]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Collective activation checkout ───────────────────────────────────────
  const TIER_PRODUCT_M = {
    s: process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_SMALL_PRODUCT_ID,
    m: process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_MEDIUM_PRODUCT_ID,
    l: process.env.NEXT_PUBLIC_CREEM_COLLECTIVE_LARGE_PRODUCT_ID,
  };

  async function handleActivateCollectiveMobile(collectiveId, tier) {
    if (!collectiveId || !tier || tier === 'xl') return;
    const productId = TIER_PRODUCT_M[tier];
    if (!productId) return;
    setActivatingCollective(true);
    localStorage.removeItem('creem_checkout_done');
    try {
      const res  = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId, collectiveId, successUrl: '/checkout-popup-success?checkout_type=collective_activate' }) });
      const data = await res.json();
      if (!data.checkoutUrl) { setActivatingCollective(false); return; }

      let colActivated = false;

      const colCleanup = () => {
        clearInterval(collectiveCheckoutPollRef.current); collectiveCheckoutPollRef.current = null;
        clearInterval(collectiveWebhookPollRef.current);  collectiveWebhookPollRef.current  = null;
        clearTimeout(collectiveCheckoutTimeout.current);  collectiveCheckoutTimeout.current = null;
        window.removeEventListener('storage', onColStorage);
        window.removeEventListener('message', onColMessage);
        localStorage.removeItem('creem_checkout_done');
        setCheckoutIframeUrl(null);
        setActivatingCollective(false);
      };

      const onColSuccess = async () => {
        if (colActivated) return;
        colActivated = true;
        colCleanup();
        await refreshCurrentUser?.();
        refreshCollectives?.();
        setSubReloadKey(k => k + 1);
        setActivateSheet(null);
        setActivationBanner('success');
      };

      const onColStorage = (e) => { if (e.key !== 'creem_checkout_done') return; let d; try { d = JSON.parse(e.newValue); } catch { return; } if (d?.checkoutType !== 'collective_activate') return; onColSuccess(); };
      const onColMessage = (e) => { if (e.origin !== window.location.origin) return; if (e.data?.type !== 'creem_checkout_success') return; if (e.data?.checkoutType !== 'collective_activate') return; onColSuccess(); };

      collectiveCheckoutPollRef.current = setInterval(() => {
        const stored = localStorage.getItem('creem_checkout_done');
        if (!stored) return;
        let d; try { d = JSON.parse(stored); } catch { return; }
        if (d?.checkoutType !== 'collective_activate') return;
        onColSuccess();
      }, 400);

      window.addEventListener('storage', onColStorage);
      window.addEventListener('message', onColMessage);

      // Webhook poll — catches the case where localStorage/postMessage is missed.
      // NOTE: /api/auth/profile returns { profile, collectives } — collectives is top-level, NOT inside profile.
      collectiveWebhookPollRef.current = setInterval(async () => {
        try {
          const r = await fetch('/api/auth/profile?real=1', { cache: 'no-store' });
          if (!r.ok) return;
          const { collectives: profileCollectives } = await r.json();
          const updated = (profileCollectives || []).find(c => c.collective_id === collectiveId);
          if (updated?.status === 'active') onColSuccess();
        } catch {}
      }, 1500);

      // Safety net: after 90s close the modal and show pending banner
      collectiveCheckoutTimeout.current = setTimeout(() => {
        if (colActivated) return;
        colCleanup();
        setActivationBanner('pending');
      }, 90000);

      setCheckoutIframeUrl(data.checkoutUrl);
    } catch { setActivatingCollective(false); }
  }

  async function closeCollectiveCheckoutMobile() {
    clearInterval(collectiveCheckoutPollRef.current); collectiveCheckoutPollRef.current = null;
    clearInterval(collectiveWebhookPollRef.current);  collectiveWebhookPollRef.current  = null;
    clearTimeout(collectiveCheckoutTimeout.current);  collectiveCheckoutTimeout.current = null;
    setCheckoutIframeUrl(null);
    setActivatingCollective(false);
    // Check if payment already went through before manual close
    try {
      const r = await fetch('/api/auth/profile?real=1', { cache: 'no-store' });
      if (r.ok) {
        const { collectives: profileCollectives } = await r.json();
        const updated = (profileCollectives || []).find(c => c.collective_id === activateSheet?.id);
        if (updated?.status === 'active') {
          setActivateSheet(null);
          setActivationBanner('success');
          refreshCurrentUser?.();
          refreshCollectives?.();
          setSubReloadKey(k => k + 1);
          return;
        }
      }
    } catch {}
    // Payment not confirmed yet — refresh anyway and show pending
    await refreshCurrentUser?.();
    refreshCollectives?.();
    setSubReloadKey(k => k + 1);
    setActivationBanner('pending');
  }

  const [resumeColSheet,       setResumeColSheet]       = useState(null); // { collectiveId, name, creem_subscription_id, periodEnd }
  const [resumingCollectiveId, setResumingCollectiveId] = useState(null);

  async function handleResumeCollectiveMobile() {
    const { collectiveId, creem_subscription_id } = resumeColSheet || {};
    if (!creem_subscription_id) return;
    setResumingCollectiveId(collectiveId);
    try {
      const res  = await fetch('/api/subscriptions/resume', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId: creem_subscription_id, collectiveId }) });
      const data = await res.json();
      if (res.ok) {
        setCollectiveSubs(prev => prev.map(c => c.collective_id === collectiveId ? { ...c, subscription_status: 'active', subscription_period_end: null } : c));
        await refreshCurrentUser?.();
        setResumeColSheet(null);
      } else {
        setSubAlertMsg(data.error || tk('resumeError'));
      }
    } catch { setSubAlertMsg(tk('resumeError')); }
    finally { setResumingCollectiveId(null); }
  }

  const [portalLoading,      setPortalLoading]      = useState(false);
  const [portalConfirmOpen,  setPortalConfirmOpen]  = useState(false);

  function openPortalConfirm() { setPortalConfirmOpen(true); }

  async function handleOpenPortal() {
    setPortalConfirmOpen(false);
    setPortalLoading(true);
    try {
      const res  = await fetch('/api/billing/portal');
      const data = await res.json();
      if (data.portalUrl) window.open(data.portalUrl, '_blank', 'noopener,noreferrer');
    } catch {}
    finally { setPortalLoading(false); }
  }

  async function handleChangePlanMobile(collectiveId, tier) {
    if (!tier) return;
    setChangingPlan(true); setChangePlanError('');
    try {
      const res  = await fetch(`/api/collectives/${collectiveId}/change-plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier }) });
      const data = await res.json();
      if (res.status === 422 && data.error === 'too_many_members') { setChangePlanError(tk('changePlanDowngradeBlock', { n: data.current - data.allowed })); setChangingPlan(false); return; }
      if (!res.ok) { setChangePlanError(data.error || tk('errorGeneric')); setChangingPlan(false); return; }
      setChangePlanSheet(null);
      setChangePlanConfirm(false);
      setSubReloadKey(k => k + 1);
      await refreshCurrentUser?.(); refreshCollectives?.();
      setActivationBanner('success');
    } catch { setChangePlanError(tk('connectionError')); }
    finally { setChangingPlan(false); }
  }

  // ── Load subscription data on mount ──────────────────────────────────────
  useEffect(() => {
    if (!currentUser || isDemoMode) return;

    fetch('/api/auth/profile')
      .then(r => r.json())
      .then(({ premiumSub, ownedCollectiveSubs }) => {
        setCollectiveSubs(ownedCollectiveSubs ?? []);
        const subId = premiumSub?.creem_subscription_id || null;
        setPremiumSubId(subId);
        setPremiumSubStarted(premiumSub?.created_at || null);
        setPremiumIsScheduledCancel(premiumSub?.status === 'scheduled_cancel');
        setPremiumCancelAt(premiumSub?.status === 'scheduled_cancel' ? (premiumSub.period_end || null) : null);
        setPremiumRenewalAt(premiumSub?.status !== 'scheduled_cancel' ? (premiumSub?.period_end || null) : null);

        if (subId) {
          setSubDetailLoading(true);
          fetch('/api/subscriptions/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subscriptionId: subId }),
          })
            .then(r => r.ok ? r.json() : null)
            .then(d => {
              if (!d) return;
              if (d.corrected_subscription_id) setPremiumSubId(d.corrected_subscription_id);
              if (d.created_at) setPremiumSubStarted(d.created_at);
              if (d.status === 'scheduled_cancel') {
                setPremiumIsScheduledCancel(true);
                if (d.current_period_end) setPremiumCancelAt(d.current_period_end);
              } else if (d.status === 'canceled' || d.status === 'expired') {
                setPremiumSubId(null);
              } else {
                const renewal = d.next_billing_date || d.current_period_end;
                if (renewal) setPremiumRenewalAt(renewal);
              }
              if (d.billing_cycle_count != null) setPremiumBillingCycles(d.billing_cycle_count);
            })
            .finally(() => setSubDetailLoading(false));
        }
      });

    setSubHistoryLoading(true); // eslint-disable-line react-hooks/set-state-in-effect
    fetch('/api/subscriptions/history')
      .then(r => r.ok ? r.json() : { events: [] })
      .then(d => setSubHistory(d.events ?? []))
      .catch(() => setSubHistory([]))
      .finally(() => setSubHistoryLoading(false));
  }, [currentUser?.id, subReloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Creem checkout redirect handler ──────────────────────────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stored = sessionStorage.getItem('creem_elofizetes_result');
    if (stored) {
      try { setActivationBanner(JSON.parse(stored).status); } catch {} // eslint-disable-line react-hooks/set-state-in-effect
      sessionStorage.removeItem('creem_elofizetes_result');
      refreshCurrentUser?.().then(() => { refreshSupabaseData?.(); setSubReloadKey(k => k + 1); });
      return;
    }
    const params = new URLSearchParams(window.location.search);

    // Tab-fallback: Creem redirected back after collective activation payment
    if (params.has('collective_activated')) {
      window.history.replaceState({}, '', '/elofizetes');
      clearInterval(collectiveCheckoutPollRef.current); collectiveCheckoutPollRef.current = null;
      clearInterval(collectiveWebhookPollRef.current);  collectiveWebhookPollRef.current  = null;
      clearTimeout(collectiveCheckoutTimeout.current);  collectiveCheckoutTimeout.current = null;
      localStorage.removeItem('creem_checkout_done');
      setCheckoutIframeUrl(null);
      setActivatingCollective(false);
      refreshCurrentUser?.().then(() => {
        refreshCollectives?.();
        setSubReloadKey(k => k + 1);
        setActivationBanner('success');
      });
      return;
    }

    if (!params.has('upgraded')) return;
    window.history.replaceState({}, '', '/elofizetes');
    const subscriptionId = params.get('subscription_id');
    const customerId     = params.get('customer_id');
    const finish = (status) => {
      sessionStorage.setItem('creem_elofizetes_result', JSON.stringify({ status }));
      window.location.replace('/elofizetes');
    };
    if (subscriptionId) {
      fetch('/api/checkout/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId, customerId }) })
        .then(res => finish(res.ok ? 'success' : res.status === 503 ? 'pending' : 'error'))
        .catch(() => finish('error'));
    } else { finish('error'); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Derived state ─────────────────────────────────────────────────────────
  const isPremium        = currentUser?.is_subscription_premium ?? false;
  const isOnTrial        = !isPremium && currentUser?.subscription_tier === 'trial' && currentUser?.trial_ends_at && new Date(currentUser.trial_ends_at) > new Date();
  const effectivePremium = isEffectivePremium(currentUser ?? {});
  const effectiveTier    = getEffectiveTier(currentUser);
  const paid             = paidPlan(currentUser);
  const daysLeft         = isOnTrial ? Math.max(0, Math.ceil((new Date(currentUser.trial_ends_at) - new Date()) / 86400000)) : 0;

  const PLANS = [
    {
      key: 'free',
      name: t('free'), price: '0 Ft', priceNote: t('freePriceNote'), icon: Zap, color: '#6B7280',
      features: [t('freeFeatures')],
      noCta: true,
    },
    {
      key: 'basic',
      name: t('basic'), price: planPrice('basic', locale), priceNote: t('perMonthVat'), icon: Zap, color: '#1D4ED8',
      productId: process.env.NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID,
      features: [t('basicFeature1'), t('basicFeature2'), t('basicFeature3'), t('basicFeature4')],
      cta: t('basicCta'),
    },
    {
      key: 'trial',
      name: t('trial'), price: `${daysLeft} nap`, priceNote: t('trialActive'), icon: Clock, color: '#C2410C',
      note: t('trialCardNote'),
      features: [t('trialFeature1'), t('trialFeature2'), { text: t('trialFeature3'), highlight: true }, t('trialFeature4'), t('trialFeature5')],
      cta: t('trialCta'),
      productId: process.env.NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID,
      highlight: isOnTrial,
    },
    {
      key: 'premium',
      name: t('premium'), price: planPrice('premium', locale), priceNote: t('perMonthVat'), icon: Star, color: HEADER,
      highlight: !isOnTrial,
      productId: process.env.NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID,
      features: [t('premiumFeature1'), t('premiumFeature2'), { text: t('premiumFeature3'), highlight: true }, t('premiumFeature4'), t('premiumFeature5'), t('premiumFeature6')],
      cta: t('upgradeButton'),
    },
    {
      key: 'collective',
      name: t('collective'), price: t('collectivePriceLabel'), priceNote: t('perPackage'), icon: Building2, color: 'var(--accent)',
      features: [t('collectiveFeature1', { price: planPrice('s', locale) }), t('collectiveFeature2', { price: planPrice('m', locale) }), t('collectiveFeature3', { price: planPrice('l', locale) }), t('collectiveFeature4'), t('collectiveFeature5')],
      note: t('collectiveNote'), cta: t('startCollective'), createCollective: true,
    },
  ];

  const subBadge       = premiumIsScheduledCancel
    ? { label: tp('subCancels'), bg: '#FFF4E5', fg: '#6B3A00' }
    : { label: tp('subActive'),  bg: '#E7F4EC', fg: '#14532D' };
  const subNote = premiumIsScheduledCancel
    ? (premiumCancelAt ? tp('subActiveUntil', { date: formatDate(premiumCancelAt) }) : tp('subActiveUntilPeriod'))
    : (premiumRenewalAt ? tp('subNextRenewal', { date: formatDate(premiumRenewalAt) }) : tp('subRenewsMonthly'));

  // ── Subscription handlers ─────────────────────────────────────────────────
  const handleCancelPremium = async () => {
    if (!premiumSubId) { setSubAlertMsg(tp('subscriptionIdMissing')); return; }
    setSubBusy(true);
    try {
      const res  = await fetch('/api/subscriptions/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId: premiumSubId }) });
      const data = await res.json();
      if (res.ok) {
        const endDate = data.subscription_period_end ?? null;
        setPremiumIsScheduledCancel(true); setPremiumCancelAt(endDate); setPremiumRenewalAt(null);
        setSubSheet(null);
        setCanceledSheet({ accessUntil: endDate ? formatDate(endDate) : null });
      } else { setSubAlertMsg(data.error || tp('cancelErrorMsg')); }
    } catch { setSubAlertMsg(tp('cancelErrorMsg')); }
    finally { setSubBusy(false); }
  };

  const handleResumePremium = async () => {
    if (!premiumSubId) { setSubAlertMsg(tp('subscriptionIdMissing')); return; }
    setSubBusy(true);
    try {
      const res = await fetch('/api/subscriptions/resume', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId: premiumSubId }) });
      if (res.ok) {
        setPremiumIsScheduledCancel(false); setPremiumCancelAt(null);
        setSubSheet(null);
        setResumedSheet(true);
        await refreshCurrentUser();
      } else { const d = await res.json(); setSubAlertMsg(d.error || tp('resumeErrorMsg')); }
    } catch { setSubAlertMsg(tp('resumeErrorMsg')); }
    finally { setSubBusy(false); }
  };

  const handleCancelCollective = async (collective) => {
    setSubBusy(true);
    try {
      const res  = await fetch('/api/subscriptions/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId: collective.creem_subscription_id, collectiveId: collective.collective_id }) });
      const data = await res.json();
      setSubSheet(null);
      if (res.ok) {
        const end = data.subscription_period_end ?? null;
        setCollectiveSubs(prev => prev.map(c => c.collective_id === collective.collective_id ? { ...c, subscription_status: 'scheduled_cancel', subscription_period_end: end } : c));
        setCanceledSheet({ accessUntil: end ? formatDate(end) : null, collectiveName: collective.name });
      } else { setSubAlertMsg(data.error || tp('cancelErrorMsg')); }
    } catch { setSubAlertMsg(tp('cancelErrorMsg')); }
    finally { setSubBusy(false); }
  };

  async function handleCreateCollective(e) {
    e.preventDefault();
    if (!createColName.trim()) return;
    setCreatingCol(true);
    setCreateColError('');
    const result = await createCollective(createColName.trim());
    setCreatingCol(false);
    if (!result.ok) {
      setCreateColError(result.data?.error || tk('createError'));
      return;
    }
    const newId = result.data?.collective?.id;
    const newName = createColName.trim();
    setCreateColOpen(false);
    setCreateColName('');
    refreshCollectives?.();
    // Stay on /elofizetes and open the tier picker for the new collective directly
    if (newId) {
      setActivateSheet({ id: newId, name: newName });
      setActivateTier(null);
    }
  }

  // ── Checkout handlers ─────────────────────────────────────────────────────
  // Changes the running Basic subscription instead of starting a second one
  async function handleUpgrade() {
    setUpgrading(true);
    setCheckoutError('');
    try {
      const res  = await fetch('/api/subscriptions/upgrade-personal', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setCheckoutError(data.error || t('checkoutError'));
      else if (data.pending) setActivationBanner('pending');
      else {
        await refreshCurrentUser?.(); refreshSupabaseData?.(); setSubReloadKey(k => k + 1);
        setActivationBanner('success');
      }
    } catch { setCheckoutError(t('checkoutError')); }
    finally { setUpgrading(false); setUpgradeOpen(false); }
  }

  async function handleCheckout(plan) {
    if (plan.createCollective) { setCreateColOpen(true); return; }
    if (plan.key === 'premium' && paid === 'basic') { setUpgradeOpen(true); return; }
    if (!plan.productId) { if (plan.href) router.push(plan.href); else setCheckoutError(t('checkoutError')); return; }
    setLoadingPlan(plan.key);
    setCheckoutError('');
    try {
      const res  = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId: plan.productId, successUrl: '/checkout-popup-success?checkout_type=elofizetes_premium' }) });
      const data = await res.json();
      if (!data.checkoutUrl) { setCheckoutError(data.error || t('checkoutError')); setLoadingPlan(null); return; }

      let activated = false;

      const cleanupCheckout = () => {
        clearInterval(checkoutPollRef.current);  checkoutPollRef.current = null;
        clearInterval(webhookPollRef.current);   webhookPollRef.current  = null;
        clearTimeout(checkoutTimeout.current);   checkoutTimeout.current = null;
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('message', onMessage);
        localStorage.removeItem('creem_checkout_done');
        setCheckoutIframeUrl(null);
        setLoadingPlan(null);
      };

      const activate = async (payload) => {
        if (activated) return;
        // Clear localStorage immediately so a second event can't double-fire
        localStorage.removeItem('creem_checkout_done');

        if (payload._fromWebhook) {
          activated = true;
          cleanupCheckout();
          await refreshCurrentUser(); refreshSupabaseData?.();
          setActivationBanner('success');
          setSubReloadKey(k => k + 1);
          return;
        }

        try {
          const r = await fetch('/api/checkout/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId: payload.subscriptionId, customerId: payload.customerId }) });
          if (r.ok) {
            activated = true;
            cleanupCheckout();
            await refreshCurrentUser(); refreshSupabaseData?.(); setSubReloadKey(k => k + 1);
            setActivationBanner('success');
          } else if (r.status === 401 || r.status === 503) {
            // 503: not verifiable yet — the webhook grants it
            // Session expired — webhook poll will catch the premium grant, keep running
            console.warn('[checkout] activate 401: session expired, webhook poll will recover');
          } else {
            activated = true;
            cleanupCheckout();
            setActivationBanner('error');
          }
        } catch {
          // Network error — webhook poll will recover
          console.warn('[checkout] activate network error, webhook poll will recover');
        }
      };

      const onStorage = (e) => { if (e.key !== 'creem_checkout_done') return; let d; try { d = JSON.parse(e.newValue); } catch { return; } if (d?.checkoutType !== 'elofizetes_premium') return; activate(d); };
      const onMessage = (e) => { if (e.origin !== window.location.origin) return; if (e.data?.type !== 'creem_checkout_success') return; if (e.data?.checkoutType !== 'elofizetes_premium') return; activate(e.data); };

      checkoutPollRef.current = setInterval(() => { const stored = localStorage.getItem('creem_checkout_done'); if (!stored) return; let d; try { d = JSON.parse(stored); } catch { return; } if (d?.checkoutType !== 'elofizetes_premium') return; activate(d); }, 400);
      window.addEventListener('storage', onStorage);
      window.addEventListener('message', onMessage);
      setCheckoutIframeUrl(data.checkoutUrl);

      webhookPollRef.current = setInterval(async () => {
        try {
          const r = await fetch('/api/auth/profile?real=1', { cache: 'no-store' });
          if (!r.ok) return;
          const { profile } = await r.json();
          if (plan.key === 'basic' ? profile?.subscription_tier === 'basic' : profile?.is_subscription_premium) activate({ _fromWebhook: true });
        } catch {}
      }, 3000);

      // Safety net: after 90s close the modal and show "activating shortly" message
      checkoutTimeout.current = setTimeout(() => {
        if (activated) return;
        cleanupCheckout();
        setActivationBanner('pending');
      }, 90000);
    } catch { setCheckoutError(t('checkoutError')); setLoadingPlan(null); }
  }

  async function closeCheckoutIframe() {
    clearInterval(checkoutPollRef.current);  checkoutPollRef.current = null;
    clearInterval(webhookPollRef.current);   webhookPollRef.current  = null;
    clearTimeout(checkoutTimeout.current);   checkoutTimeout.current = null;
    const stored = localStorage.getItem('creem_checkout_done');
    if (stored) {
      try {
        const d = JSON.parse(stored);
        if (d?.checkoutType === 'elofizetes_premium' && d?.subscriptionId) {
          setCheckoutIframeUrl(null); localStorage.removeItem('creem_checkout_done');
          fetch('/api/checkout/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId: d.subscriptionId, customerId: d.customerId }) })
            .then(async r => { if (r.ok) { await refreshCurrentUser(); refreshSupabaseData?.(); setSubReloadKey(k => k + 1); } setActivationBanner(r.ok ? 'success' : r.status === 503 ? 'pending' : 'error'); })
            .catch(() => setActivationBanner('error'));
          setLoadingPlan(null); return;
        }
      } catch {}
    }
    setCheckoutIframeUrl(null); localStorage.removeItem('creem_checkout_done'); setLoadingPlan(null);
    await refreshCurrentUser();
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="m-screen-2 m-scroll" style={{ background: DEEP, paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
      <style>{`@keyframes epspin{to{transform:rotate(360deg)}}`}</style>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header style={{ position: 'relative', overflow: 'hidden', background: HEADER, borderRadius: '0 0 32px 32px', boxSizing: 'border-box', padding: `max(18px, env(safe-area-inset-top)) 16px 24px`, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -120, width: 300, height: 300, borderRadius: 150, background: 'rgba(255,255,255,0.10)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button type="button" onClick={() => router.back()} aria-label="Vissza" style={{ width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ChevL />
          </button>
          <span style={{ height: 36, padding: '0 14px', borderRadius: 18, fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.18)', color: '#fff', maxWidth: '55%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {isOnTrial ? <><Clock size={12} color="#fff" /> {t('trialActive')} · {daysLeft}n</> : isPremium ? <><Star size={12} color="#FDE047" fill="#FDE047" /> {t('premium')}</> : effectiveTier === 'basic' ? <><Zap size={12} color="rgba(255,255,255,0.8)" /> {t('basic')}</> : <><Zap size={12} color="rgba(255,255,255,0.8)" /> {t('free')}</>}
          </span>
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Műveletek" style={{ width: 48, height: 48, borderRadius: 24, border: 0, background: 'rgba(255,255,255,0.18)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" /></svg>
          </button>
        </div>
        <span style={{ position: 'relative', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' }}>{t('pageTitle')}</span>
        <h1 style={{ position: 'relative', margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>{t('subtitle')}</h1>
        {isOnTrial && <span style={{ position: 'relative', fontSize: 15, fontWeight: 600, color: 'rgba(255,255,255,0.92)' }}>{t('trialDaysLeftBanner', { days: daysLeft })}</span>}
      </header>

      {/* ── Menu sheet ─────────────────────────────────────────────────────── */}
      {menuOpen && (
        <>
          <button onClick={() => setMenuOpen(false)} aria-label="Bezárás" style={{ position: 'fixed', inset: 0, zIndex: 40, border: 0, padding: 0, background: 'rgba(14,17,22,.55)', cursor: 'pointer' }} />
          <MenuSheet profile={currentUser} subscriptionLabel={isPremium ? t('premium') : isOnTrial ? t('trialActive') : effectiveTier === 'basic' ? t('basic') : t('free')} onLogout={logout} onClose={() => setMenuOpen(false)} />
        </>
      )}

      {/* ── Body ───────────────────────────────────────────────────────────── */}
      <div style={{ padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>

        {/* Activation banners */}
        {activationBanner === 'error' && (
          <div style={{ background: 'var(--m-danger-bg)', borderRadius: 18, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertCircle size={18} color="var(--m-danger)" style={{ flexShrink: 0 }} />
            <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: 'var(--m-danger)' }}>{t('activateError')}</span>
            <button type="button" onClick={() => setActivationBanner(null)} style={{ flexShrink: 0, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--m-danger)', display: 'flex' }}><X size={16} /></button>
          </div>
        )}
        {activationBanner === 'pending' && (
          <div style={{ background: '#FFF7ED', borderRadius: 18, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Clock size={18} color="#B45309" style={{ flexShrink: 0 }} />
            <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: '#78350F', lineHeight: 1.4 }}>{t('activatePending')}</span>
            <button type="button" onClick={() => setActivationBanner(null)} style={{ flexShrink: 0, background: 'none', border: 'none', cursor: 'pointer', color: '#B45309', display: 'flex' }}><X size={16} /></button>
          </div>
        )}
        {checkoutError && (
          <div style={{ background: 'var(--m-danger-bg)', borderRadius: 18, padding: '12px 14px', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <AlertCircle size={16} color="var(--m-danger)" style={{ flexShrink: 0, marginTop: 1 }} />
            <span style={{ fontSize: 14, color: 'var(--m-danger)' }}>{checkoutError}</span>
          </div>
        )}

        {/* ── Section: Active Subscriptions ──────────────────────────────── */}
        <h2 style={{ margin: '8px 0 4px', fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: '#fff' }}>{t('sectionActiveSubscriptions')}</h2>

        {/* ── Pod 0: My Subscription ─────────────────────────────────────── */}
        <div style={{ background: '#fff', borderRadius: 26, boxShadow: CARD_SH, overflow: 'hidden', border: `2px solid ${openPlan === 'my_subscription' ? (isPremium ? HEADER : '#6B7280') : 'transparent'}`, transition: 'border-color 0.2s' }}>
          <button type="button" onClick={() => setOpenPlan(prev => prev === 'my_subscription' ? null : 'my_subscription')} style={{ width: '100%', border: 0, background: 'transparent', cursor: 'pointer', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left' }}>
            <div style={{ width: 40, height: 40, borderRadius: 13, flexShrink: 0, background: isPremium ? `${HEADER}22` : '#6B728022', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {isPremium ? <Star size={19} color={HEADER} /> : <Zap size={19} color="#6B7280" />}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 16, color: '#0E1116' }}>{t('mySubscriptionTitle')}</div>
              <div style={{ fontSize: 13, color: '#5A5F68', marginTop: 1 }}>
                {isPremium ? (premiumIsScheduledCancel ? tp('scheduledCancelNoDate') : (premiumRenewalAt ? tp('subNextRenewal', { date: formatDate(premiumRenewalAt) }) : tp('subRenewsMonthly'))) : (isOnTrial ? t('trialActive') : t('planFree'))}
              </div>
            </div>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={openPlan === 'my_subscription' ? HEADER : '#8A8F98'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transition: 'transform 0.22s', transform: openPlan === 'my_subscription' ? 'rotate(180deg)' : 'rotate(0deg)' }}>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>

          {openPlan === 'my_subscription' && (
            <div style={{ padding: '0 16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>

              {/* Trial banner */}
              {isOnTrial && (
                <div style={{ padding: 12, borderRadius: 14, background: '#FFF4E5', color: '#6B3A00', fontSize: 14, fontWeight: 700 }}>
                  {tp('trialBannerText', { days: daysLeft })}
                </div>
              )}

              {/* Plan info card */}
              {isPremium && (
                <div style={{ background: '#F9F8F5', borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b style={{ fontSize: 15, color: '#0E1116' }}>{t('premium')}</b>
                    <span style={{ height: 22, padding: '0 8px', borderRadius: 11, fontSize: 11, fontWeight: 700, background: subBadge.bg, color: subBadge.fg, display: 'inline-flex', alignItems: 'center' }}>{subBadge.label}</span>
                  </div>
                  {subDetailLoading && <span style={{ fontSize: 12, color: '#8A8F98' }}>{tp('subLoadingDetails')}</span>}
                  {premiumSubStarted && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ color: '#5A5F68' }}>{tp('subStartedLabel')}</span><span style={{ fontWeight: 700 }}>{formatDate(premiumSubStarted)}</span></div>}
                  {/* Next payment — always shown once details loaded */}
                  {!subDetailLoading && !premiumIsScheduledCancel && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ color: '#5A5F68' }}>{tp('subNextRenewalLabel')}</span>
                      <span style={{ fontWeight: 700 }}>{premiumRenewalAt ? formatDate(premiumRenewalAt) : '—'}</span>
                    </div>
                  )}
                  {/* Cancelled: show expiry + no further payments */}
                  {premiumIsScheduledCancel && premiumCancelAt && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ color: '#5A5F68' }}>{tp('subActiveUntilLabel')}</span>
                      <span style={{ fontWeight: 700, color: '#B45309' }}>{formatDate(premiumCancelAt)}</span>
                    </div>
                  )}
                  {!subDetailLoading && premiumIsScheduledCancel && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ color: '#5A5F68' }}>{tp('subNextRenewalLabel')}</span>
                      <span style={{ fontWeight: 700, color: '#B71C1C' }}>{tp('subNextPaymentNone')}</span>
                    </div>
                  )}
                  {premiumBillingCycles != null && premiumBillingCycles > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ color: '#5A5F68' }}>{tp('subBillingCyclesLabel')}</span><span style={{ fontWeight: 700 }}>{premiumBillingCycles}×</span></div>}
                </div>
              )}

              {/* Cancel / Resume button */}
              {isPremium && premiumSubId && (
                <button onClick={() => premiumIsScheduledCancel ? handleResumePremium() : setSubSheet('cancelPrem')} disabled={subBusy} style={{ width: '100%', height: 48, border: 0, borderRadius: 24, fontSize: 14, fontWeight: 700, cursor: subBusy ? 'default' : 'pointer', background: premiumIsScheduledCancel ? '#14532D' : '#B71C1C', color: '#fff', opacity: subBusy ? 0.7 : 1 }}>
                  {subBusy ? (premiumIsScheduledCancel ? tp('subResumingBtn') : tp('cancelingBtn')) : (premiumIsScheduledCancel ? tp('subResumeBtn') : tp('premiumCancel'))}
                </button>
              )}

              {/* Manage payment details — Basic subscribers cancel here */}
              {paid && (
                <button onClick={openPortalConfirm} disabled={portalLoading} style={{ width: '100%', height: 48, border: 0, borderRadius: 24, fontSize: 14, fontWeight: 700, cursor: portalLoading ? 'default' : 'pointer', background: '#1e3a8a', color: '#fff', opacity: portalLoading ? 0.6 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  {portalLoading ? tp('portalOpening') : tp('managePayment')}
                </button>
              )}

              {/* Collective subs */}
              {collectiveSubs.length > 0 && (
                <>
                  <SecLabel>{tp('activeSubs')}</SecLabel>
                  {collectiveSubs.map(c => {
                    const tierLabel = c.collective_tier === 's' ? tp('collectiveSmall') : c.collective_tier === 'm' ? tp('collectiveMedium') : c.collective_tier === 'l' ? tp('collectiveLarge') : null;
                    const isCancelling = c.subscription_status === 'scheduled_cancel';
                    return (
                      <div key={c.collective_id} style={{ background: '#F9F8F5', borderRadius: 14, padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 14, color: '#0E1116', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                          <div style={{ fontSize: 12, color: '#5A5F68' }}>
                            {c.is_inclusive ? tk('includedInPremium') : (tierLabel || tk('inclusiveLabel'))}
                            {isCancelling && c.subscription_period_end ? ` · ${tk('scheduledCancelUntil', { status: '', date: formatDate(c.subscription_period_end) }).trim()}` : ''}
                          </div>
                        </div>
                        {!c.is_inclusive && !isCancelling && (
                          <button onClick={() => setSubSheet({ type: 'cancelCol', collective: c })} style={{ height: 36, padding: '0 12px', border: 0, borderRadius: 18, background: '#B71C1C', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
                            {tp('cancelSubscriptionBtn')}
                          </button>
                        )}
                        {isCancelling && (
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#B45309', flexShrink: 0 }}>{tk('statusScheduledCancel')}</span>
                        )}
                      </div>
                    );
                  })}
                </>
              )}

              {/* History */}
              <SecLabel>{tp('historyTitle')}</SecLabel>
              {subHistoryLoading && <span style={{ fontSize: 12, color: '#8A8F98' }}>{tp('subLoadingDetails')}</span>}
              {!subHistoryLoading && subHistory?.length === 0 && <span style={{ fontSize: 12, color: '#8A8F98' }}>{tp('historyEmpty')}</span>}
              {!subHistoryLoading && subHistory?.length > 0 && (
                <div className="scroll-y-hidden" style={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 280 }}>
                  {subHistory.slice(0, 10).map((ev, i) => {
                    const isLast = i === Math.min(subHistory.length, 10) - 1;
                    const isPayment = ev.source === 'creem';
                    const { icon, label, color } = (() => {
                      if (isPayment) return { icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2"/><path d="M1 10h22"/></svg>, label: tp('historyPayment'), color: '#14532D' };
                      if (ev.type === 'activated') return { icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10"/></svg>, label: tp('historyActivated'), color: '#14532D' };
                      if (ev.type === 'cancelled') return { icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>, label: tp('historyCancelled'), color: '#B45309' };
                      if (ev.type === 'resumed') return { icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M1 4v6h6M23 20v-6h-6"/><path d="M20.49 9A9 9 0 1 0 21 12"/></svg>, label: tp('historyResumed'), color: '#1D4ED8' };
                      return { icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>, label: ev.action?.includes('admin') ? tp('historyAdminChange') : tp('historyDeactivated'), color: '#5A5F68' };
                    })();
                    const amountStr = isPayment && ev.amount ? ` · ${(ev.amount / 100).toLocaleString('hu-HU')} ${ev.currency}` : '';
                    return (
                      <div key={ev.id ?? i} style={{ display: 'flex', gap: 10, paddingBottom: isLast ? 0 : 10 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, width: 26 }}>
                          <div style={{ width: 26, height: 26, borderRadius: 13, background: `${color}18`, color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{icon}</div>
                          {!isLast && <div style={{ width: 1.5, flex: 1, background: '#E8E5DF', marginTop: 3 }} />}
                        </div>
                        <div style={{ flex: 1, paddingBottom: isLast ? 0 : 10, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{label}{amountStr}</div>
                          <div style={{ fontSize: 11, fontWeight: 600, color: '#8A8F98', marginTop: 1 }}>{ev.date ? new Date(ev.date).toLocaleDateString('hu-HU', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Section: Basic / Premium ───────────────────────────────────── */}
        <h2 style={{ margin: '12px 0 4px', fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: '#fff' }}>{t('sectionTiers')}</h2>

        {/* ── Plan cards (upgrade options) ───────────────────────────────── */}
        {PLANS.filter(p => p.key !== 'collective').map(plan => {
          const isCurrent =
            (plan.key === 'free'    && effectiveTier === 'free') ||
            (plan.key === 'trial'   && isOnTrial && !paid) ||
            (plan.key === paid);
          if (plan.key === 'trial' && (!isOnTrial || paid)) return null;
          // No second personal plan: a paying user gets no buy button on the other one
          const noCta = plan.noCta || (!!paid && plan.key !== paid && !(paid === 'basic' && plan.key === 'premium'));
          const note = plan.key === 'basic' && isOnTrial && !paid ? t('trialBasicNote') : plan.note;
          return (
            <PlanCard key={plan.key} plan={{ ...plan, noCta, note }} isCurrent={isCurrent} isOpen={openPlan === plan.key} onToggle={() => setOpenPlan(prev => prev === plan.key ? null : plan.key)} isLoading={loadingPlan === plan.key} onAction={() => !isCurrent && !noCta && handleCheckout(plan)} lockedBanner={null} t={t} />
          );
        })}
        {(() => {
          const plan = PLANS.find(p => p.key === 'collective');
          if (!plan) return null;
          const banner = isPremium ? null : isOnTrial ? t('collectiveTrialNote') : t('collectiveLockedBanner');
          return <PlanCard key="collective" plan={plan} isCurrent={false} isOpen={openPlan === 'collective'} onToggle={() => setOpenPlan(prev => prev === 'collective' ? null : 'collective')} isLoading={false} onAction={() => !banner && handleCheckout(plan)} lockedBanner={banner} t={t} />;
        })()}

        {/* ── Section: Collectives ───────────────────────────────────────── */}
        {/* Show when premium OR when the user owns a (possibly frozen) inclusive collective */}
        {(effectivePremium || (appCollectives || []).some(c => c.role === 'owner' && c.is_inclusive)) && <h2 style={{ margin: '12px 0 4px', fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: '#fff' }}>{tk('collectiveCardSectionTitle')}</h2>}

        {/* ── Collective cards ────────────────────────────────────────────── */}
        {(() => {
          const ownedCollectives = (appCollectives || []).filter(c => c.role === 'owner');
          const hasOwnedInclusive = ownedCollectives.some(c => c.is_inclusive);
          if (!effectivePremium && !hasOwnedInclusive) return null;
          if (!ownedCollectives.length) return null;

          const TIER_MAX   = { xs: 1, s: 3, m: 6, l: 9 };
          const TIER_LABEL = { xs: 'XS', s: 'S', m: 'M', l: 'L' };
          const STATUS_CHIP = {
            not_activated:    { bg: '#FFF4CD', color: '#B45309', label: tk('statusNotActivated') },
            frozen:           { bg: '#FDECEC', color: '#B71C1C', label: tk('statusFrozen') },
            active:           { bg: '#E7F4EC', color: '#14532D', label: tk('statusActive') },
            scheduled_cancel: { bg: '#FFF4E5', color: '#6B3A00', label: tk('statusScheduledCancel') },
          };

          return (
            <>
              {ownedCollectives.map(col => {
                const isInclusive  = col.is_inclusive ?? false;
                const colStatus    = col.status ?? 'active';
                const isNotAct     = colStatus === 'not_activated';
                const isFrozen     = colStatus === 'frozen';
                const subData      = collectiveSubs.find(s => s.collective_id === col.collective_id);
                const isScheduled  = subData?.subscription_status === 'scheduled_cancel';
                const full         = fullCollectives.find(c => c.id === col.collective_id);
                const isExpanded   = expandedColId === col.collective_id;

                // Chip: show scheduled_cancel status over active when relevant
                const chipKey   = isScheduled ? 'scheduled_cancel' : colStatus;
                const statusChip = STATUS_CHIP[chipKey] || STATUS_CHIP.active;
                const tierKey   = col.collective_tier ?? 'xs';
                const tierLabel = TIER_LABEL[tierKey] ?? tierKey.toUpperCase();

                // Seat data from fullCollectives
                const activeCollabs  = (full?.members || []).filter(m => m.status === 'active' && m.role !== 'owner').length;
                const pendingInvites = (full?.pending_invitations || []).length;
                const usedSeats      = activeCollabs + pendingInvites;
                const maxSeats       = TIER_MAX[tierKey] ?? 1;
                const freeSeats      = Math.max(0, maxSeats - usedSeats);

                const pc = podColor(col.color_slot ?? col.collective_id);

                return (
                  <div key={col.collective_id} style={{ borderRadius: 22, overflow: 'hidden', boxShadow: CARD_SH }}>

                    {/* ── Header strip (pod color bg) ── */}
                    <button
                      type="button"
                      onClick={() => setExpandedColId(isExpanded ? null : col.collective_id)}
                      style={{ width: '100%', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12, background: pc.bg, border: 0, cursor: 'pointer', textAlign: 'left' }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 16, color: pc.fg, marginBottom: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{col.name}</div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: subData?.subscription_period_end && !isNotAct && !isFrozen ? 5 : 0 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: 'rgba(255,255,255,0.18)', color: pc.fg }}>{statusChip.label}</span>
                          {!isNotAct && (
                            <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: 'rgba(255,255,255,0.18)', color: pc.fg }}>
                              {isInclusive ? tk('includedInPremium') : `${tierLabel} · ${usedSeats}/${maxSeats} ${tk('seatsLabel')}`}
                            </span>
                          )}
                        </div>
                        {subData?.subscription_period_end && !isNotAct && !isFrozen && (
                          <div style={{ fontSize: 12, color: pc.soft, fontWeight: 600 }}>
                            {isScheduled ? tk('cardAccessUntil') : tk('cardNextPayment')}: <span style={{ fontWeight: 700, color: pc.fg }}>{formatDate(subData.subscription_period_end)}</span>
                          </div>
                        )}
                      </div>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={pc.soft} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transition: 'transform 0.2s', transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                        <path d="M6 9l6 6 6-6"/>
                      </svg>
                    </button>

                    {/* ── Expanded content (white body) ── */}
                    {isExpanded && (
                      <div style={{ padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 10, background: '#fff' }}>
                        <div style={{ height: 1, background: 'rgba(14,17,22,0.08)' }} />

                        {/* Info rows */}
                        {!isNotAct && !isInclusive && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {/* Seats bar */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: 13, color: '#5A5F68', fontWeight: 600 }}>{tk('seatsUsed', { used: usedSeats, total: maxSeats })}</span>
                              <span style={{ fontSize: 13, fontWeight: 700, color: freeSeats === 0 ? '#DC2626' : '#16A34A' }}>
                                {freeSeats === 0 ? tk('seatsFullLabel') : tk('seatsFreeLabel', { n: freeSeats })}
                              </span>
                            </div>
                            {/* Seat progress bar */}
                            <div style={{ height: 6, borderRadius: 3, background: 'rgba(14,17,22,0.1)', overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${Math.min(100, (usedSeats / maxSeats) * 100)}%`, borderRadius: 3, background: freeSeats === 0 ? '#DC2626' : pc.bg, transition: 'width 0.3s' }} />
                            </div>
                            {pendingInvites > 0 && (
                              <span style={{ fontSize: 12, color: '#B45309' }}>{tk('pendingCount', { count: pendingInvites })}</span>
                            )}
                          </div>
                        )}

                        {!isNotAct && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {full?.created_at && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                <span style={{ color: '#5A5F68', fontWeight: 600 }}>{tk('cardCreatedAt')}</span>
                                <span style={{ fontWeight: 700, color: '#0E1116' }}>{new Date(full.created_at).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                              </div>
                            )}
                            {subData?.subscription_period_end && !isNotAct && !isFrozen && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                                <span style={{ color: '#5A5F68', fontWeight: 600 }}>{isScheduled ? tk('cardAccessUntil') : tk('cardNextPayment')}</span>
                                <span style={{ fontWeight: 700, color: isScheduled ? '#B45309' : '#0E1116' }}>{formatDate(subData.subscription_period_end)}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Action buttons */}
                        <div style={{ marginTop: 6 }} />
                        {isNotAct && (
                          <button type="button" onClick={() => { setActivateSheet({ id: col.collective_id, name: col.name }); setActivateTier(null); }} style={{ width: '100%', height: 48, border: 0, borderRadius: 24, background: '#B45309', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                            {tk('activateBtn')}
                          </button>
                        )}
                        {isFrozen && !isInclusive && (
                          <button type="button" onClick={openPortalConfirm} style={{ width: '100%', height: 48, border: 0, borderRadius: 24, background: '#0D9488', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                            {tk('resumeSubscription')}
                          </button>
                        )}
                        {!isNotAct && !isFrozen && !isInclusive && isScheduled && (
                          <button type="button" onClick={() => setResumeColSheet({ collectiveId: col.collective_id, name: col.name, creem_subscription_id: subData?.creem_subscription_id, periodEnd: subData?.subscription_period_end })} style={{ width: '100%', height: 48, border: 0, borderRadius: 24, background: '#14532D', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                            {tk('resumeConfirmLabel')}
                          </button>
                        )}
                        {!isNotAct && !isFrozen && !isInclusive && !isScheduled && (
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button type="button" onClick={() => { setChangePlanSheet({ id: col.collective_id, name: col.name, tier: col.collective_tier }); setChangePlanTier(col.collective_tier || 's'); setChangePlanError(''); setChangePlanConfirm(false); }} style={{ flex: 1, height: 48, border: 0, borderRadius: 24, background: '#1e3a8a', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                              {tk('menuChangePlan')}
                            </button>
                            <button type="button" onClick={() => setCancelColSheet({ id: col.collective_id, name: col.name, creem_subscription_id: subData?.creem_subscription_id, periodEnd: subData?.subscription_period_end ?? null })} style={{ flex: 1, height: 48, border: 0, borderRadius: 24, background: '#B71C1C', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                              {tk('menuCancelSub')}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          );
        })()}

        <p style={{ textAlign: 'center', fontSize: 13, color: 'rgba(255,255,255,0.45)', marginTop: 8 }}>
          {t('contactQuestion')}{' '}
          <a href="mailto:info@okosszaki.hu" style={{ color: 'rgba(255,255,255,0.65)', fontWeight: 600 }}>info@okosszaki.hu</a>
        </p>
      </div>

      {/* ── Create collective sheet ───────────────────────────────────────────── */}
      <Sheet isOpen={createColOpen} onClose={() => { setCreateColOpen(false); setCreateColName(''); setCreateColError(''); }} ariaLabel={tk('createStep1Title')} zIndex={70}>
        <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, lineHeight: 1.1, color: '#0E1116' }}>{tk('createStep1Title')}</span>
        {createColError && (
          <div style={{ background: '#FDECEC', borderRadius: 14, padding: '10px 14px', fontSize: 14, color: '#B71C1C', display: 'flex', gap: 8 }}>
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /><span>{createColError}</span>
          </div>
        )}
        <form onSubmit={handleCreateCollective} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#0E1116' }}>{tk('collectiveName')}</span>
            <input type="text" required autoFocus value={createColName} onChange={e => setCreateColName(e.target.value)} placeholder="pl. Kovács és Társai"
              style={{ height: 56, border: 0, borderRadius: 20, background: '#fff', padding: '0 16px', fontSize: 17, fontWeight: 500, color: '#0E1116', boxShadow: '0 1px 0 rgba(14,17,22,0.05),0 10px 20px -16px rgba(14,17,22,0.4)', width: '100%', boxSizing: 'border-box', outline: 'none' }}
            />
          </label>
          <p style={{ margin: 0, fontSize: 13, color: '#5A5F68', lineHeight: 1.5 }}>{tk('createStep1Hint')}</p>
          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <button type="button" onClick={() => { setCreateColOpen(false); setCreateColName(''); setCreateColError(''); }} disabled={creatingCol} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: creatingCol ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: creatingCol ? 0.4 : 1 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
            <button type="submit" disabled={!createColName.trim() || creatingCol} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, cursor: (!createColName.trim() || creatingCol) ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: (!createColName.trim() || creatingCol) ? 0.4 : 1 }}>
              {creatingCol ? <><Loader2 size={18} className="animate-spin" /> {tk('creating')}</> : tk('next')}
            </button>
          </div>
        </form>
      </Sheet>

      {/* ── Activation sheet (tier picker) ──────────────────────────────────── */}
      <Sheet isOpen={!!activateSheet} onClose={() => !activatingCollective && setActivateSheet(null)} ariaLabel={tk('activateTitle')} zIndex={70}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, lineHeight: 1.1, color: '#0E1116' }}>{tk('activateTitle')}</span>
          <button onClick={() => !activatingCollective && setActivateSheet(null)} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
        </div>
        {activateSheet && (() => {
          const TIERS = [
            { code: 's', label: tk('tierS'), price: planPrice('s', locale) },
            { code: 'm', label: tk('tierM'), price: planPrice('m', locale) },
            { code: 'l', label: tk('tierL'), price: planPrice('l', locale) },
            { code: 'xl', label: tk('tierXl'), price: null },
          ];
          return (
            <>
              <span style={{ fontSize: 14, color: '#5A5F68', fontWeight: 600 }}>{activateSheet.name}</span>
              {TIERS.map(tier => {
                const isXl = tier.code === 'xl';
                const isSelected = activateTier === tier.code;
                return (
                  <button key={tier.code} type="button" onClick={() => !isXl && setActivateTier(tier.code)} style={{ width: '100%', padding: '12px 16px', borderRadius: 18, border: 0, background: '#fff', boxShadow: isSelected ? 'inset 0 0 0 2px #B45309' : 'none', cursor: isXl ? 'default' : 'pointer', textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15, color: '#0E1116' }}>{tier.label}</div>
                      {tier.price && <div style={{ fontSize: 13, color: '#5A5F68' }}>{tier.price}{tk('perMonthVat')}</div>}
                      {isXl && <a href="mailto:info@okosszaki.hu" style={{ fontSize: 13, color: '#2563eb' }}>{tk('xlContactLink')}</a>}
                    </div>
                    {isSelected && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#B45309" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10"/></svg>}
                  </button>
                );
              })}
              <div style={{ display: 'flex', gap: 10, marginTop: 60 }}>
                <button type="button" onClick={() => setActivateSheet(null)} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
                <button type="button" disabled={!activateTier || activateTier === 'xl' || activatingCollective} onClick={() => handleActivateCollectiveMobile(activateSheet.id, activateTier)} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#B45309', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: (!activateTier || activateTier === 'xl') ? 0.4 : 1 }}>
                  {activatingCollective ? tk('loadingCheckout') : tk('proceedToPayment')}
                </button>
              </div>
            </>
          );
        })()}
      </Sheet>

      {/* ── Change plan sheet ────────────────────────────────────────────────── */}
      <Sheet isOpen={!!changePlanSheet} onClose={() => !changingPlan && (setChangePlanSheet(null), setChangePlanConfirm(false))} ariaLabel={tk('changePlanTitle')} zIndex={70}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, lineHeight: 1.1, color: '#0E1116' }}>
            {changePlanConfirm ? tk('changePlanConfirmTitle') : tk('changePlanTitle')}
          </span>
          <button onClick={() => !changingPlan && (changePlanConfirm ? setChangePlanConfirm(false) : (setChangePlanSheet(null), setChangePlanConfirm(false)))} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            {changePlanConfirm
              ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6"/></svg>
              : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
            }
          </button>
        </div>

        {changePlanSheet && !changePlanConfirm && (() => {
          const TIERS = [
            { code: 's', label: tk('tierS'), price: planPrice('s', locale) },
            { code: 'm', label: tk('tierM'), price: planPrice('m', locale) },
            { code: 'l', label: tk('tierL'), price: planPrice('l', locale) },
          ];
          const tierOrder = { s: 1, m: 2, l: 3 };
          const isUpgrade = (tierOrder[changePlanTier] ?? 0) > (tierOrder[changePlanSheet.tier] ?? 0);
          const canProceed = !!changePlanTier && changePlanTier !== changePlanSheet.tier;
          return (
            <>
              {changePlanError && (
                <div style={{ padding: '10px 14px', borderRadius: 14, background: '#FDECEC', fontSize: 14, color: '#B71C1C' }}>
                  {changePlanError}{' '}
                  <a href="/kollektivak" style={{ color: '#B71C1C', fontWeight: 700 }}>{tk('changePlanManageMembers')}</a>
                </div>
              )}
              {TIERS.map(tier => {
                const isSelected = changePlanTier === tier.code;
                const isCurrent  = changePlanSheet.tier === tier.code;
                return (
                  <button key={tier.code} type="button" onClick={() => { setChangePlanTier(tier.code); setChangePlanError(''); }} style={{ width: '100%', padding: '12px 16px', borderRadius: 18, border: `2px solid ${isSelected ? '#2563eb' : '#EDEBE5'}`, background: isSelected ? '#EFF6FF' : '#fff', cursor: 'pointer', textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15, color: '#0E1116', display: 'flex', gap: 8, alignItems: 'center' }}>
                        {tier.label}
                        {isCurrent && <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: '#E7F4EC', color: '#14532D' }}>{t('currentPlan')}</span>}
                      </div>
                      <div style={{ fontSize: 13, color: '#5A5F68' }}>{tier.price}{tk('perMonthVat')}</div>
                    </div>
                  </button>
                );
              })}
              {canProceed && (
                <div style={{ background: isUpgrade ? '#EFF6FF' : '#F0FDF4', border: `1px solid ${isUpgrade ? '#BFDBFE' : '#BBF7D0'}`, borderRadius: 14, padding: '12px 14px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <span style={{ fontSize: 18, flexShrink: 0 }}>{isUpgrade ? '💳' : '💰'}</span>
                  <span style={{ fontSize: 13, color: isUpgrade ? '#1D4ED8' : '#14532D', lineHeight: 1.55 }}>
                    {isUpgrade ? tk('changePlanUpgradeNotice') : tk('changePlanDowngradeNotice')}
                  </span>
                </div>
              )}
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" onClick={() => { setChangePlanSheet(null); setChangePlanConfirm(false); }} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
                <button type="button" disabled={!canProceed} onClick={() => setChangePlanConfirm(true)} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, cursor: canProceed ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: canProceed ? 1 : 0.4 }}>
                  {isUpgrade ? tk('upgradeConfirmLabel') : tk('downgradeConfirmLabel')}
                </button>
              </div>
            </>
          );
        })()}

        {changePlanSheet && changePlanConfirm && (() => {
          const TIER_LABEL = { s: tk('tierS'), m: tk('tierM'), l: tk('tierL') };
          const tierOrder = { s: 1, m: 2, l: 3 };
          const isUpgrade = (tierOrder[changePlanTier] ?? 0) > (tierOrder[changePlanSheet.tier] ?? 0);
          const net   = PRICE_EUR[changePlanTier] ?? 0;
          const afa   = Math.round(net * 27) / 100;
          const gross = net + afa;
          const fmt = (n) => formatEur(n, locale);
          return (
            <>
              {/* Plan summary card */}
              <div style={{ background: '#F9F8F5', borderRadius: 18, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, color: '#5A5F68', fontWeight: 600 }}>{tk('changePlanNew')}</span>
                  <span style={{ fontSize: 15, fontWeight: 700, color: '#0E1116' }}>{TIER_LABEL[changePlanTier]}</span>
                </div>
                <div style={{ height: 1, background: '#EDEBE5' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 13, color: '#5A5F68', fontWeight: 600 }}>{tk('changePlanNetPrice')}</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: '#0E1116' }}>{fmt(net)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 13, color: '#5A5F68', fontWeight: 600 }}>{'ÁFA (27%)'}</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: '#0E1116' }}>{fmt(afa)}</span>
                </div>
                <div style={{ height: 1, background: '#EDEBE5' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#0E1116' }}>{tk('changePlanGross')}</span>
                  <span style={{ fontSize: 16, fontWeight: 800, color: '#0E1116' }}>{withHuf(gross, locale)}</span>
                </div>
              </div>
              {/* Charge notice */}
              <div style={{ background: isUpgrade ? '#EFF6FF' : '#F0FDF4', border: `1px solid ${isUpgrade ? '#BFDBFE' : '#BBF7D0'}`, borderRadius: 14, padding: '12px 14px' }}>
                <span style={{ fontSize: 13, color: isUpgrade ? '#1D4ED8' : '#14532D', lineHeight: 1.55 }}>
                  {isUpgrade ? tk('changePlanChargeNote') : tk('changePlanCreditNote')}
                </span>
              </div>
              {/* Action buttons */}
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" disabled={changingPlan} onClick={() => setChangePlanConfirm(false)} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: changingPlan ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6"/></svg>
                </button>
                <button type="button" disabled={changingPlan} onClick={() => handleChangePlanMobile(changePlanSheet.id, changePlanTier)} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: isUpgrade ? '#1D4ED8' : '#14532D', color: '#fff', fontSize: 17, fontWeight: 700, cursor: changingPlan ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: changingPlan ? 0.7 : 1 }}>
                  {changingPlan ? <><SpinSvg /> {tk('menuChecking')}</> : (isUpgrade ? tk('changePlanPayNow') : tk('changePlanConfirmDowngrade'))}
                </button>
              </div>
            </>
          );
        })()}
      </Sheet>

      {/* ── Cancel collective sheet ──────────────────────────────────────────── */}
      <Sheet isOpen={!!cancelColSheet} onClose={() => !cancelColBusy && setCancelColSheet(null)} ariaLabel={tk('cancelConfirmTitle')} zIndex={70}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, lineHeight: 1.1, color: '#0E1116' }}>{tk('cancelConfirmTitle')}</span>
          <button onClick={() => !cancelColBusy && setCancelColSheet(null)} disabled={cancelColBusy} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: cancelColBusy ? 'default' : 'pointer', flexShrink: 0, opacity: cancelColBusy ? 0.4 : 1 }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
        </div>
        {cancelColSheet && (
          <>
            <div style={{ background: '#FFF8EC', border: '1px solid #F5C842', borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#7A4F00' }}>
                {tk('cancelConfirmBody', { name: cancelColSheet.name, date: cancelColSheet.periodEnd ? formatDate(cancelColSheet.periodEnd) : tp('endOfBillingPeriod') })}
              </span>
              <span style={{ fontSize: 13, color: '#7A4F00', lineHeight: 1.5 }}>
                {tp('cancelCollectiveWarning')}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" disabled={cancelColBusy} onClick={() => setCancelColSheet(null)} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: cancelColBusy ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: cancelColBusy ? 0.4 : 1 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
              <button type="button" disabled={cancelColBusy} onClick={async () => {
                const c = cancelColSheet;
                setCancelColBusy(true);
                try {
                  const res  = await fetch('/api/subscriptions/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscriptionId: c.creem_subscription_id, collectiveId: c.id }) });
                  const data = await res.json().catch(() => ({}));
                  if (res.ok) {
                    const end = data.subscription_period_end ?? null;
                    setCollectiveSubs(prev => prev.map(s => s.collective_id === c.id ? { ...s, subscription_status: 'scheduled_cancel', subscription_period_end: end } : s));
                    setSubReloadKey(k => k + 1);
                    setCancelColSheet(null);
                    setCanceledSheet({ accessUntil: end ? formatDate(end) : null, collectiveName: c.name });
                  }
                  await refreshCurrentUser?.(); refreshCollectives?.();
                } catch {}
                finally { setCancelColBusy(false); }
              }} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#B71C1C', color: '#fff', fontSize: 17, fontWeight: 700, cursor: cancelColBusy ? 'default' : 'pointer', opacity: cancelColBusy ? 0.8 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                {cancelColBusy ? <><SpinSvg /> {tp('cancelingBtn')}</> : tk('menuCancelSub')}
              </button>
            </div>
          </>
        )}
      </Sheet>

      {/* ── Checkout iframe (shared: premium + collective) ───────────────────── */}
      {checkoutIframeUrl && (() => {
        const onClose = activatingCollective ? closeCollectiveCheckoutMobile : closeCheckoutIframe;
        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)' }}>
            <div style={{ position: 'absolute', inset: 0 }} onClick={onClose} />
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '92vh', borderRadius: '16px 16px 0 0', overflow: 'hidden', background: '#fff', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 1rem 0.5rem', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', flexShrink: 0 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>{t('securePayment')}</span>
                <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', color: '#64748b' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
              </div>
              <iframe src={checkoutIframeUrl} style={{ flex: 1, border: 'none', width: '100%' }} aria-label={t('securePayment')} allow="payment" />
            </div>
          </div>
        );
      })()}

      {/* ── Subscription sub-sheets ─────────────────────────────────────────── */}
      <Sheet
        isOpen={subSheet === 'cancelPrem'}
        onClose={() => setSubSheet(null)}
        ariaLabel={tp('premiumCancelTitle')}
        zIndex={70}
        footer={
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={() => setSubSheet(null)} disabled={subBusy} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: subBusy ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: subBusy ? 0.4 : 1 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
            <button onClick={handleCancelPremium} disabled={subBusy} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#B71C1C', color: '#fff', fontSize: 17, fontWeight: 700, cursor: subBusy ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: subBusy ? 0.7 : 1 }}>
              {subBusy ? <><SpinSvg />{tp('cancelingBtn')}</> : tp('cancelSubscriptionBtn')}
            </button>
          </div>
        }
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, lineHeight: 1.1, color: '#0E1116' }}>{tp('premiumCancelTitle')}</span>
          <button onClick={() => setSubSheet(null)} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
        </div>
        {premiumRenewalAt ? (
          <div style={{ padding: '12px 14px', borderRadius: 14, background: '#FFF7ED', border: '1px solid #FED7AA' }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: '#9A3412', display: 'block', marginBottom: 6 }}>{tp('premiumCancelContentDate', { date: formatDate(premiumRenewalAt) })}</span>
            <span style={{ fontSize: 14, fontWeight: 500, color: '#9A3412', lineHeight: 1.5 }}>{tp('premiumCanceledDataNote')}</span>
          </div>
        ) : (
          <span style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.45, color: '#0E1116' }}>{tp('premiumCancelContent')}</span>
        )}
        <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68', lineHeight: 1.5 }}>{tp('premiumCanceledResumeHint')}</span>
      </Sheet>

      <Sheet
        isOpen={subSheet?.type === 'cancelCol'}
        onClose={() => setSubSheet(null)}
        ariaLabel={tp('cancelCollectiveTitle')}
        zIndex={70}
        footer={subSheet?.type === 'cancelCol' ? (
          <>
            <button onClick={() => handleCancelCollective(subSheet.collective)} disabled={subBusy} style={{ height: 60, border: 0, borderRadius: 30, background: '#B71C1C', color: '#fff', fontSize: 17, fontWeight: 700, cursor: subBusy ? 'default' : 'pointer', width: '100%', opacity: subBusy ? 0.8 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              {subBusy ? <><SpinSvg /> {tp('cancelingBtn')}</> : tp('cancelSubscriptionBtn')}
            </button>
            <button onClick={() => setSubSheet(null)} disabled={subBusy} style={{ height: 56, border: 0, borderRadius: 28, background: '#EFEDE6', color: '#0E1116', fontSize: 16, fontWeight: 700, cursor: subBusy ? 'default' : 'pointer', width: '100%', opacity: subBusy ? 0.4 : 1 }}>{tp('keepSubscriptionBtn')}</button>
          </>
        ) : undefined}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, lineHeight: 1.1, color: '#0E1116' }}>{tp('cancelCollectiveTitle')}</span>
          <button onClick={() => setSubSheet(null)} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
        </div>
        {subSheet?.type === 'cancelCol' && (
          <div style={{ background: '#FFF8EC', border: '1px solid #F5C842', borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: '#7A4F00' }}>
              {tp('cancelCollectiveConfirmText', {
                name: subSheet.collective.name,
                date: subSheet.collective.subscription_period_end ? formatDate(subSheet.collective.subscription_period_end) : tp('endOfBillingPeriod'),
              })}
            </span>
            <span style={{ fontSize: 13, color: '#7A4F00', lineHeight: 1.5 }}>
              {tp('cancelCollectiveWarning')}
            </span>
          </div>
        )}
      </Sheet>

      <Sheet
        isOpen={subSheet === 'ok'}
        onClose={() => setSubSheet(null)}
        zIndex={70}
        footer={subOkData ? (
          <button onClick={() => setSubSheet(null)} style={{ height: 60, border: 0, borderRadius: 30, background: HEADER, color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>{tp('ok')}</button>
        ) : undefined}
      >
        {subOkData && (
          <>
            <span style={{ alignSelf: 'center', width: 64, height: 64, borderRadius: 32, background: '#E7F4EC', color: '#14532D', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><CheckSvg /></span>
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, textAlign: 'center', color: '#0E1116' }}>{subOkData.title}</span>
            <span style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.45, textAlign: 'center', color: '#0E1116' }}>{subOkData.text}</span>
            {subOkData.notes?.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {subOkData.notes.map((note, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', borderRadius: 14, background: '#F5F4F0' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#14532D" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }}><path d="M5 12l5 5 9-10"/></svg>
                    <span style={{ fontSize: 14, fontWeight: 600, color: '#3A3F47', lineHeight: 1.45 }}>{note}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Sheet>

      {/* ── Resume collective confirmation sheet ─────────────────────────────── */}
      {resumeColSheet && (() => {
        const fmtDate    = iso => iso ? new Date(iso).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' }) : null;
        const endDate    = fmtDate(resumeColSheet.periodEnd);
        const isResuming = resumingCollectiveId === resumeColSheet.collectiveId;
        return (
          <Sheet
            isOpen={!!resumeColSheet}
            onClose={() => !resumingCollectiveId && setResumeColSheet(null)}
            ariaLabel={tk('resumeMenuTitle')}
            zIndex={80}
            footer={
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" onClick={() => setResumeColSheet(null)} disabled={isResuming} style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', fontSize: 17, fontWeight: 700, cursor: isResuming ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: isResuming ? 0.4 : 1 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
                <button type="button" onClick={handleResumeCollectiveMobile} disabled={isResuming} style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#14532D', color: '#fff', fontSize: 17, fontWeight: 700, cursor: isResuming ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: isResuming ? 0.7 : 1 }}>
                  {isResuming ? <><SpinSvg /> {tk('resumingLabel')}</> : tk('resumeConfirmLabel')}
                </button>
              </div>
            }
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, lineHeight: 1.1, color: '#0E1116' }}>{tk('resumeMenuTitle')}</span>
              <button onClick={() => !resumingCollectiveId && setResumeColSheet(null)} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
            </div>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68' }}>{resumeColSheet.name}</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: '#F5F4F0', borderRadius: 16, padding: '14px 16px' }}>
              {endDate && (
                <span style={{ fontSize: 14, color: '#0E1116', lineHeight: 1.5 }}>
                  {tk('resumeModalCurrentEnd', { date: endDate })}
                </span>
              )}
              <span style={{ fontSize: 14, color: '#0E1116', lineHeight: 1.5 }}>
                {endDate
                  ? tk('resumeModalNextPayment', { date: endDate })
                  : tk('resumeMenuConfirmMsg', { name: resumeColSheet.name })}
              </span>
            </div>
          </Sheet>
        );
      })()}

      <Sheet
        isOpen={!!subAlertMsg}
        onClose={() => setSubAlertMsg('')}
        ariaLabel={tc('error')}
        zIndex={90}
        footer={subAlertMsg ? (
          <button onClick={() => setSubAlertMsg('')} style={{ height: 60, border: 0, borderRadius: 30, background: '#0E1116', color: '#fff', fontSize: 17, fontWeight: 700, cursor: 'pointer', width: '100%' }}>{tc('ok')}</button>
        ) : undefined}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 24, fontWeight: 700, lineHeight: 1.1, color: '#0E1116' }}>{tc('error')}</span>
          <button onClick={() => setSubAlertMsg('')} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
        </div>
        {subAlertMsg && (
          <span style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.45, color: '#0E1116' }}>{subAlertMsg}</span>
        )}
      </Sheet>

      <Sheet
        isOpen={upgradeOpen}
        onClose={() => !upgrading && setUpgradeOpen(false)}
        title={t('upgradeConfirmTitle')}
        footer={
          <button type="button" onClick={handleUpgrade} disabled={upgrading} style={{ width: '100%', height: 56, border: 0, borderRadius: 28, background: HEADER, color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', opacity: upgrading ? 0.7 : 1 }}>
            {upgrading ? t('redirecting') : t('upgradeConfirmButton')}
          </button>
        }
      >
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6 }}>{t('upgradeConfirmBody', { price: planPrice('premium', locale) })}</p>
      </Sheet>

      <SubscriptionSuccessSheet
        isOpen={activationBanner === 'success'}
        onClose={() => setActivationBanner(null)}
        tier={paid}
      />
      <SubscriptionCanceledSheet
        isOpen={!!canceledSheet}
        onClose={() => setCanceledSheet(null)}
        accessUntil={canceledSheet?.accessUntil}
      />
      <SubscriptionResumedSheet
        isOpen={resumedSheet}
        onClose={() => setResumedSheet(false)}
      />

      {portalConfirmOpen && (
        <Sheet isOpen onClose={() => setPortalConfirmOpen(false)} title={tp('portalConfirmTitle')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 12, padding: '14px 16px', borderRadius: 16, background: '#F0F9FF', alignItems: 'flex-start' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0369A1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true">
                <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
              </svg>
              <p style={{ margin: 0, fontSize: 14, color: '#0C4A6E', lineHeight: 1.6, fontWeight: 500 }}>
                {tp('portalConfirmBody')}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => setPortalConfirmOpen(false)}
                aria-label={tp('portalConfirmCancel')}
                style={{ flex: 2, height: 60, border: 0, borderRadius: 30, background: '#EFEDE6', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
              <button
                type="button"
                onClick={handleOpenPortal}
                disabled={portalLoading}
                style={{ flex: 10, height: 60, border: 0, borderRadius: 30, background: '#1e3a8a', color: '#fff', fontSize: 15, fontWeight: 800, cursor: portalLoading ? 'default' : 'pointer', opacity: portalLoading ? 0.6 : 1 }}
              >
                {portalLoading ? tp('portalOpening') : tp('portalConfirmCta')}
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
