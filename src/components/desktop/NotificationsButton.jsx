'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Bell, CheckCheck } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import Modal from '@/components/Modal';
import { apiFetch } from '@/lib/apiFetch';

function relativeTime(iso, locale) {
  const diff = Date.now() - new Date(iso).getTime();
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (diff < 3600000) return rtf.format(-Math.floor(diff / 60000), 'minute');
  if (diff < 86400000) return rtf.format(-Math.floor(diff / 3600000), 'hour');
  if (diff < 7 * 86400000) return rtf.format(-Math.floor(diff / 86400000), 'day');
  return new Date(iso).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

// Header bell with the list of in-app notifications (desktop)
export default function NotificationsButton() {
  const t = useTranslations('notifications');
  const locale = useLocale();
  const router = useRouter();
  const { isDemoMode } = useApp();
  const [list, setList] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    if (isDemoMode) return;
    apiFetch('/api/notifications')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d) { setList(d.notifications ?? []); setUnread(d.unreadCount ?? 0); } })
      .catch(() => {});
  }, [isDemoMode]);

  useEffect(() => {
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  // Marks on screen first; a failed write is corrected by the next load
  const markRead = (body, ids) => {
    const now = new Date().toISOString();
    const hit = (n) => !n.read_at && (!ids || ids.includes(n.id));
    setUnread(prev => (ids ? Math.max(0, prev - list.filter(hit).length) : 0));
    setList(prev => prev.map(n => (hit(n) ? { ...n, read_at: now } : n)));
    apiFetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .catch(() => load());
  };

  const tap = (n) => {
    if (!n.read_at) markRead({ ids: [n.id] }, [n.id]);
    if (n.link) { setOpen(false); router.push(n.link); }
  };

  return (
    <>
      <button
        type="button"
        className="dk-btn dk-btn-g"
        style={{ width: 44, padding: 0, justifyContent: 'center', position: 'relative' }}
        aria-label={unread > 0 ? `${t('title')}: ${t('unread', { count: unread })}` : t('title')}
        onClick={() => { setOpen(true); load(); }}
      >
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && <span className="dk-dot-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>

      <Modal isOpen={open} onClose={() => setOpen(false)} title={t('title')} maxWidth="520px">
        {list.some(n => !n.read_at) && (
          <button type="button" className="dk-btn dk-btn-l" style={{ marginBottom: 12 }} onClick={() => markRead({ all: true })}>
            <CheckCheck size={16} aria-hidden="true" /> {t('markAllRead')}
          </button>
        )}
        {list.length === 0 && <p className="dk-m">{t('empty')}</p>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '60vh', overflowY: 'auto' }}>
          {list.map(n => (
            <button key={n.id} type="button" className={`dk-note${n.read_at ? '' : ' dk-note-new'}`} onClick={() => tap(n)}>
              <b>{n.title}</b>
              {n.body && <span className="dk-note-body">{n.body}</span>}
              <span className="dk-m">{relativeTime(n.created_at, locale)}{n.link ? ` · ${t('open')} →` : ''}</span>
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}
