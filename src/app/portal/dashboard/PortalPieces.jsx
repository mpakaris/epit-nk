'use client';

import { useState } from 'react';
import Lightbox from '@/components/Lightbox';
import { ChevronDown } from 'lucide-react';

export function PhotoGrid({ photos }) {
  const [lb, setLb] = useState(null);
  if (!photos?.length) return null;

  const lbItems = photos.filter(p => !p.mime_type?.startsWith('application/'));
  const lbIndexOf = (p) => lbItems.findIndex(m => m.id === p.id);

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))', gap: 3, marginTop: '0.65rem', borderRadius: 8, overflow: 'hidden' }}>
        {photos.map((p) => {
          const isPdf = p.mime_type === 'application/pdf';
          const url = p.drive_view_url || p.thumbnail_url;
          if (isPdf) {
            return (
              <a key={p.id} href={url} target="_blank" rel="noopener noreferrer"
                style={{ aspectRatio: '1', overflow: 'hidden', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 4, textDecoration: 'none' }}>
                <span style={{ fontSize: '1.4rem' }}>📄</span>
                <span style={{ fontSize: '0.6rem', fontWeight: 700, color: '#475569' }}>PDF</span>
              </a>
            );
          }
          return (
            <button key={p.id} onClick={() => setLb(lbIndexOf(p))}
              style={{ aspectRatio: '1', overflow: 'hidden', background: '#e2e8f0', border: 'none', cursor: 'pointer', padding: 0 }}>
              {p.mime_type?.startsWith('video/')
                ? <div style={{ width: '100%', height: '100%', background: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem' }}>▶️</div>
                : <img src={p.thumbnail_url || p.drive_view_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
              }
            </button>
          );
        })}
      </div>
      {lb !== null && <Lightbox media={lbItems} startIndex={lb} onClose={() => setLb(null)} />}
    </>
  );
}

export const HEADING_FONT  = "'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif";

export function Pod({ color, deepBg, icon, label, count, pendingCount, children, defaultOpen }) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  return (
    <div style={{ borderRadius: 24, overflow: 'hidden', boxShadow: '0 2px 16px rgba(0,0,0,0.14)' }}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 14,
          padding: '0 20px', height: 72,
          background: color, border: 'none', cursor: 'pointer',
          borderRadius: open ? '24px 24px 0 0' : '24px',
          textAlign: 'left',
        }}
      >
        <span style={{
          flexShrink: 0, width: 44, height: 44, borderRadius: 14,
          background: 'rgba(255,255,255,0.15)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
        }}>
          {icon}
        </span>
        <span style={{
          flex: 1, fontFamily: HEADING_FONT, fontSize: 20, fontWeight: 700,
          color: '#fff', letterSpacing: '-0.01em',
        }}>
          {label}
        </span>
        {pendingCount > 0 && (
          <span style={{
            background: '#FCD34D', color: '#78350F',
            borderRadius: 99, padding: '3px 10px',
            fontSize: 12, fontWeight: 800, flexShrink: 0,
          }}>
            {pendingCount}
          </span>
        )}
        {count > 0 && (
          <span style={{
            background: 'rgba(255,255,255,0.2)', color: '#fff',
            borderRadius: 99, padding: '3px 10px',
            fontSize: 12, fontWeight: 700, flexShrink: 0,
          }}>
            {count}
          </span>
        )}
        <ChevronDown
          size={20}
          color="rgba(255,255,255,0.65)"
          style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}
        />
      </button>
      {open && (
        <div style={{ background: deepBg, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {children}
        </div>
      )}
    </div>
  );
}
