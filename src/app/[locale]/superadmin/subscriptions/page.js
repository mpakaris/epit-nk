'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { AlertModal } from '@/components/Modal';
import { formatDate } from '@/lib/constants';
import {
  ArrowLeft, ShieldCheck, CheckCircle2, Crown, Star,
  Users, Search, RefreshCw, Building2
} from 'lucide-react';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

function formatLastLogin(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const now = new Date();
  const diffDays = Math.floor((now - d) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return formatDate(iso);
}

const ROLE_LABELS = { superadmin: 'Superadmin', user: 'Member' };

export default function SuperadminSubscriptionsPage() {
  const { isSuperAdmin, loading: appLoading } = useApp();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(null);
  const [updatingCollective, setUpdatingCollective] = useState(null);
  const [successMsg, setSuccessMsg] = useState('');
  const [alertModal, setAlertModal] = useState(null);
  const [search, setSearch] = useState('');
  const [filterPremium, setFilterPremium] = useState('all');

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/superadmin/subscriptions');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setUsers(data.users);
    } catch (err) {
      setAlertModal({ message: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!appLoading && isSuperAdmin) fetchUsers();
  }, [appLoading, isSuperAdmin, fetchUsers]);

  const handleTierChange = async (user, tier) => {
    if (user.role === 'superadmin') return;
    setToggling(user.id);
    try {
      const res = await apiFetch('/api/superadmin/subscriptions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, tier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      // Update local state to reflect new tier
      const isPremium = tier === 'premium';
      const now = new Date();
      setUsers(prev => prev.map(u => u.id === user.id ? {
        ...u,
        is_subscription_premium: isPremium,
        subscription_tier: tier,
        trial_ends_at: tier === 'trial' ? new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString() : null,
        ...(tier === 'free' || tier === 'basic' ? { is_subscription_premium: false } : {}),
      } : u));
      setSuccessMsg(`${user.display_name} → ${tier}`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setAlertModal({ message: err.message });
    } finally {
      setToggling(null);
    }
  };

  const handleCollectiveTierChange = async (collective, newTier) => {
    setUpdatingCollective(collective.id);
    try {
      const res = await apiFetch('/api/superadmin/subscriptions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collectiveId: collective.id, collective_tier: newTier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setUsers(prev => prev.map(u => ({
        ...u,
        owned_collectives: u.owned_collectives.map(c =>
          c.id === collective.id ? { ...c, collective_tier: newTier } : c
        ),
      })));
      setSuccessMsg(`${collective.name} — tier: ${newTier.toUpperCase()}`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setAlertModal({ message: err.message });
    } finally {
      setUpdatingCollective(null);
    }
  };

  const handleCollectiveStatusChange = async (collective, newStatus) => {
    setUpdatingCollective(collective.id);
    try {
      const res = await apiFetch('/api/superadmin/subscriptions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collectiveId: collective.id, status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setUsers(prev => prev.map(u => ({
        ...u,
        owned_collectives: u.owned_collectives.map(c =>
          c.id === collective.id ? { ...c, status: newStatus } : c
        ),
      })));
      setSuccessMsg(`${collective.name} — status: ${newStatus}`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setAlertModal({ message: err.message });
    } finally {
      setUpdatingCollective(null);
    }
  };

  if (appLoading) return <div className="container" style={{ paddingTop: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading...</div>;

  if (!isSuperAdmin) {
    return (
      <div className="container" style={{ paddingTop: '2.5rem', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--danger)' }}>Access Denied</h2>
      </div>
    );
  }

  const filtered = users.filter(u => {
    const q = search.toLowerCase();
    const matchSearch = !q || u.display_name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
    const matchFilter =
      filterPremium === 'all' ||
      (filterPremium === 'premium' && u.is_subscription_premium) ||
      (filterPremium === 'free' && !u.is_subscription_premium) ||
      (filterPremium === 'collective' && u.owned_collectives?.length > 0);
    return matchSearch && matchFilter;
  });

  const premiumCount = users.filter(u => u.is_subscription_premium).length;
  const collectiveOwnerCount = users.filter(u => u.owned_collectives?.length > 0).length;

  return (
    <div className="container">
      <div style={{ padding: '0.85rem 0 0.25rem' }}>
        <Link href="/superadmin" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)', fontSize: '0.825rem', fontWeight: 600 }}>
          <ArrowLeft size={15} /> Back
        </Link>
      </div>

      <div className="page-header" style={{ padding: '0.5rem 0 1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--warning-text)', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', marginBottom: '0.15rem' }}>
              <ShieldCheck size={15} /> Superadmin
            </div>
            <h1 className="page-title">Subscriptions</h1>
            <p className="page-subtitle">{users.length} users · {premiumCount} premium · {collectiveOwnerCount} collective owners</p>
          </div>
          <button type="button" onClick={fetchUsers} className="btn btn-secondary btn-sm" disabled={loading}>
            <RefreshCw size={13} style={loading ? { animation: 'spin 1s linear infinite' } : {}} /> Refresh
          </button>
        </div>
      </div>

      {successMsg && (
        <div style={{ background: 'var(--success-bg)', border: '1px solid var(--success-border)', color: 'var(--success-text)', padding: '0.65rem 0.85rem', borderRadius: 'var(--radius-md)', fontSize: '0.825rem', display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '1rem' }}>
          <CheckCircle2 size={16} /><span>{successMsg}</span>
        </div>
      )}

      {/* Filters */}
      <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
          <input maxLength={LIMIT.search}
            type="text"
            className="form-control"
            placeholder="Search by name or email…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: '2rem', fontSize: '0.875rem' }}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          {[
            { key: 'all', label: 'All' },
            { key: 'premium', label: 'Premium' },
            { key: 'free', label: 'Free/Basic' },
            { key: 'collective', label: 'Collective' },
          ].map(f => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilterPremium(f.key)}
              className={filterPremium === f.key ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>Loading...</div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.5rem' }}>
          <Users size={36} color="var(--text-muted)" style={{ margin: '0 auto 0.5rem' }} />
          <h4 style={{ fontWeight: 700, marginBottom: '0.25rem' }}>No results</h4>
        </div>
      ) : (
        <div className="table-container">
          <table className="custom-table">
            <thead>
              <tr>
                <th>User</th>
                <th className="hide-mobile">Role</th>
                <th className="hide-mobile">Last login</th>
                <th className="hide-mobile">Registered</th>
                <th style={{ textAlign: 'center' }}>Personal</th>
                <th style={{ textAlign: 'center' }}>Collective tier</th>
                <th style={{ textAlign: 'center' }}>Collective status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(u => {
                const collective = u.owned_collectives?.[0] ?? null;
                const isUpdatingC = updatingCollective === collective?.id;

                return (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{u.display_name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{u.email}</div>
                    </td>
                    <td className="hide-mobile">
                      <span className={`role-tag ${u.role}`}>{ROLE_LABELS[u.role] ?? u.role}</span>
                    </td>
                    <td className="hide-mobile" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {formatLastLogin(u.last_sign_in_at)}
                    </td>
                    <td className="hide-mobile" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {formatDate(u.created_at)}
                    </td>

                    {/* Personal subscription — 3-state pill */}
                    <td style={{ textAlign: 'center' }}>
                      {u.role === 'superadmin' ? (
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>SA</span>
                      ) : (
                        <div style={{ display: 'flex', gap: 3, justifyContent: 'center' }}>
                          {[
                            { key: 'free',    label: 'Free',    bg: '#F1F5F9', color: '#64748b', activeBg: '#64748b', activeColor: '#fff' },
                            { key: 'basic',   label: 'Basic',   bg: '#EFF6FF', color: '#1D4ED8', activeBg: '#2563EB', activeColor: '#fff' },
                            { key: 'trial',   label: 'Trial',   bg: '#FFF7ED', color: '#C2410C', activeBg: '#EA580C', activeColor: '#fff' },
                            { key: 'premium', label: 'Premium', bg: '#FFFBEB', color: '#B45309', activeBg: '#D97706', activeColor: '#fff' },
                          ].map(opt => {
                            const effectiveTier = u.is_subscription_premium ? 'premium'
                              : (u.trial_ends_at && new Date(u.trial_ends_at) > new Date()) ? 'trial'
                              : (u.subscription_tier === 'basic') ? 'basic'
                              : 'free';
                            const isActive = effectiveTier === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={toggling === u.id}
                                onClick={() => handleTierChange(u, opt.key)}
                                style={{
                                  padding: '3px 8px', fontSize: '0.72rem', fontWeight: 700,
                                  border: 'none', borderRadius: 6, cursor: toggling === u.id ? 'default' : 'pointer',
                                  background: isActive ? opt.activeBg : opt.bg,
                                  color: isActive ? opt.activeColor : opt.color,
                                  opacity: toggling === u.id && !isActive ? 0.5 : 1,
                                }}
                              >
                                {toggling === u.id && isActive ? '…' : opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {/* Trial expiry hint */}
                      {u.trial_ends_at && !u.is_subscription_premium && (
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 2 }}>
                          {new Date(u.trial_ends_at) > new Date()
                            ? `ends ${new Date(u.trial_ends_at).toLocaleDateString()}`
                            : `expired ${new Date(u.trial_ends_at).toLocaleDateString()}`}
                        </div>
                      )}
                    </td>

                    {/* Collective tier */}
                    <td style={{ textAlign: 'center' }}>
                      {collective ? (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={collective.name}>
                            {collective.name}
                          </div>
                          <select
                            value={collective.collective_tier || 'xs'}
                            onChange={e => handleCollectiveTierChange(collective, e.target.value)}
                            disabled={isUpdatingC}
                            style={{ fontSize: '0.78rem', padding: '0.2rem 0.4rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                          >
                            {['xs', 's', 'm', 'l'].map(t => <option key={t} value={t}>{t.toUpperCase()}</option>)}
                          </select>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>—</span>
                      )}
                    </td>

                    {/* Collective status */}
                    <td style={{ textAlign: 'center' }}>
                      {collective ? (
                        <select
                          value={collective.status || 'active'}
                          onChange={e => handleCollectiveStatusChange(collective, e.target.value)}
                          disabled={isUpdatingC}
                          style={{ fontSize: '0.78rem', padding: '0.2rem 0.4rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                        >
                          {['active', 'frozen', 'not_activated'].map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <AlertModal isOpen={!!alertModal} onClose={() => setAlertModal(null)} message={alertModal?.message} />
    </div>
  );
}
