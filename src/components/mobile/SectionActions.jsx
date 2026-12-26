'use client';

import { useTranslations } from 'next-intl';

const BUTTON = { flex: 1, minWidth: 0, height: 60, padding: '0 4px', border: 0, borderRadius: 18, color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, fontSize: 12, fontWeight: 700, lineHeight: 1.15, cursor: 'pointer' };

function Action({ onClick, label, style, d }) {
  return (
    <button type="button" onClick={onClick} style={{ ...BUTTON, ...style }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>
      {label}
    </button>
  );
}

/** Template · Dictate · Add item: the three ways to put work into a section. */
export function SectionActions({ onTemplate, onDictate, onAdd, accent }) {
  const tM = useTranslations('mobilePods');
  return (
    <div style={{ display: 'flex', gap: 12, marginBottom: 10 }}>
      <Action onClick={onTemplate} label={tM('roomUseTemplate')} style={{ background: '#1E3A8A' }}
        d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M12 11v6M9 14h6" />
      <Action onClick={onDictate} label={tM('roomDictate')} style={{ background: '#0E1116' }}
        d="M12 1a4 4 0 014 4v6a4 4 0 01-8 0V5a4 4 0 014-4zM4.5 11.5A7.5 7.5 0 0012 19a7.5 7.5 0 007.5-7.5M12 19v4M8 23h8" />
      {onAdd && <Action onClick={onAdd} label={tM('roomAddItem')} style={{ background: accent }} d="M12 5v14M5 12h14" />}
    </div>
  );
}
