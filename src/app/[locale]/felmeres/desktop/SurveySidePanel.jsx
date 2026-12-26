'use client';

import { useTranslations } from 'next-intl';
import { ArrowRightLeft, Camera, Edit3, Trash2, X } from 'lucide-react';
import { formatDate } from '@/lib/constants';

function entryArea(entry) {
  const w = Number(entry.width_m), l = Number(entry.length_m);
  if (w > 0 && l > 0) return w * l;
  if (entry.size_m2) return Number(entry.size_m2);
  return 0;
}

function fmtArea(m2) {
  return `${m2.toFixed(1).replace('.', ',')} m²`;
}

/** Summary of the selected survey. An action is offered only when its handler is passed. */
export default function SurveySidePanel({ survey, client, entries, items, isLoading, showActions, onClose, onOpenRoom, onOpenMedia, onOpenDrawings, onRevoke, onTransfer, onDelete }) {
  const t = useTranslations('surveys');
  const tm = useTranslations('mobilePods');
  const totalArea = entries.reduce((sum, entry) => sum + entryArea(entry), 0);

  return (
    <aside
      className="dk-card"
      style={{ flexShrink: 0, width: 400, padding: 20, display: 'flex', flexDirection: 'column', gap: 14, alignSelf: 'flex-start' }}
    >
      {/* Badge + close */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="dk-badge" style={{ background: '#D9F2EE', color: '#0A5C53' }}>
          {t('desktop.panelBadge')}
        </span>
        <button
          onClick={onClose}
          aria-label={t('desktop.closePanel')}
          style={{ width: 32, height: 32, border: 0, borderRadius: 16, background: '#F1F1F3', color: '#5A5F68', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <span className="dk-n" style={{ fontSize: 26 }}>{survey.title}</span>

      <span className="dk-m">
        {client
          ? t('desktop.panelClientMeta', { client: client.name, date: formatDate(survey.updated_at || survey.created_at) })
          : t('desktop.panelNoClient', { date: formatDate(survey.updated_at || survey.created_at) })}
      </span>

      {/* Stats */}
      <div style={{ display: 'flex', gap: 10 }}>
        {[
          { label: t('desktop.panelArea'),  value: isLoading ? '…' : (totalArea > 0 ? fmtArea(totalArea) : '—') },
          { label: t('desktop.panelRooms'), value: isLoading ? '…' : entries.length },
          { label: t('desktop.panelItems'), value: isLoading ? '…' : items.length },
        ].map(stat => (
          <div key={stat.label} style={{ flex: 1, padding: 12, borderRadius: 18, background: '#F4F5F8' }}>
            <span className="dk-m" style={{ fontSize: 13 }}>{stat.label}</span>
            <br />
            <b className="dk-n" style={{ fontSize: 22 }}>{stat.value}</b>
          </div>
        ))}
      </div>

      {/* Sections label */}
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A5F68' }}>
        {t('desktop.panelRoomsLabel')}
      </span>

      {/* Sections list — max ~3 visible, scrollable */}
      {isLoading ? (
        <span style={{ fontSize: 13, color: '#8A8F98', fontWeight: 600 }}>{t('desktop.loadingRooms')}</span>
      ) : entries.length === 0 ? (
        <span style={{ fontSize: 13, color: '#8A8F98', fontWeight: 600 }}>{t('desktop.noRooms')}</span>
      ) : (
        <div className="scroll-y-hidden" style={{ maxHeight: 142, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {entries.map(entry => {
            const area = entryArea(entry);
            const itemCount = items.filter(i => i.entry_id === entry.id).length;
            return (
              <button
                key={entry.id}
                onClick={() => onOpenRoom(entry.id)}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 14, background: '#F4F5F8', fontSize: 14, fontWeight: 600, border: 0, cursor: 'pointer', textAlign: 'left', width: '100%' }}
              >
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, marginRight: 8 }}>{entry.name}</span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                  {area > 0 && <span style={{ fontSize: 13, color: '#5A5F68', fontWeight: 600 }}>{fmtArea(area)}</span>}
                  <span style={{ fontSize: 11, fontWeight: 700, background: '#1E3A8A', color: '#fff', borderRadius: 8, padding: '2px 7px' }}>
                    {itemCount}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}


      {/* Gallery + Sketches */}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="dk-btn dk-btn-l" onClick={onOpenMedia} style={{ flex: 1, justifyContent: 'center' }}>
          <Camera size={16} aria-hidden="true" />
          {t('desktop.detailMediaTitle')}
        </button>
        <button className="dk-btn dk-btn-l" onClick={onOpenDrawings} style={{ flex: 1, justifyContent: 'center' }}>
          <Edit3 size={16} aria-hidden="true" />
          {t('desktop.detailDrawingsTitle')}
        </button>
      </div>

      {/* Secondary actions */}
      {showActions && (
        <div style={{ display: 'flex', gap: 8 }}>
          {onRevoke && (
            <button className="dk-btn dk-btn-l" onClick={onRevoke} style={{ flex: 1, justifyContent: 'center' }}>
              {tm('revokeAction')}
            </button>
          )}
          {onTransfer && (
            <button
              className="dk-btn dk-btn-l"
              onClick={onTransfer}
              style={{ flex: 1, justifyContent: 'center' }}
            >
              <ArrowRightLeft size={18} aria-hidden="true" />
              {t('desktop.transferAction')}
            </button>
          )}
          {onDelete && (
            <button
              className="dk-btn"
              onClick={onDelete}
              style={{ flex: 1, justifyContent: 'center', background: '#FDECEC', color: '#B71C1C' }}
            >
              <Trash2 size={18} aria-hidden="true" />
              {t('desktop.deleteAction')}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
