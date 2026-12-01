'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import Sheet from '@/components/mobile/Sheet';

import { Trash2, Copy, PenLine, ExternalLink, ArrowUpRight } from 'lucide-react';

export default function BottomSheet({ isOpen, onClose, title, subtitle, onOpen, onDuplicate, onRename, onTransfer, onDelete, actions }) {
  const t = useTranslations('bottomSheet');

  if (!isOpen) return null;

  const Row = ({ icon: Icon, label, onClick, danger }) => (
    <button
      type="button"
      onClick={() => { onClose(); onClick?.(); }}
      style={{
        display: 'flex', alignItems: 'center', gap: 14,
        width: '100%', minHeight: 56, padding: '0 20px',
        background: 'transparent', border: 'none', cursor: 'pointer',
        fontSize: 17, fontWeight: 500, color: danger ? 'var(--danger-text)' : 'var(--text-primary)',
        textAlign: 'left',
      }}
    >
      <Icon size={20} strokeWidth={1.75} color={danger ? 'var(--danger-text)' : 'var(--text-secondary)'} aria-hidden="true" />
      {label}
    </button>
  );

  return (
    <Sheet isOpen={isOpen} onClose={onClose} ariaLabel={title} zIndex={201}>
      {/* Header */}
      <div style={{ padding: '0 4px 8px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', lineHeight: '22px' }}>{title}</div>
        {subtitle && <div style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: '20px', marginTop: 2 }}>{subtitle}</div>}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {onOpen && <Row icon={ExternalLink} label={t('open')} onClick={onOpen} />}
        {onDuplicate && <Row icon={Copy} label={t('duplicate')} onClick={onDuplicate} />}
        {onRename && <Row icon={PenLine} label={t('rename')} onClick={onRename} />}
        {onTransfer && <Row icon={ArrowUpRight} label={t('transfer')} onClick={onTransfer} />}

        {actions?.map((a, i) => (
          <React.Fragment key={i}>
            {a.dividerBefore && <div style={{ height: 1, background: 'var(--border-subtle)', margin: '4px 0' }} />}
            <Row icon={a.icon} label={a.label} onClick={a.onClick} danger={a.danger} />
          </React.Fragment>
        ))}

        {onDelete && (
          <>
            <div style={{ height: 1, background: 'var(--border-subtle)', margin: '4px 0' }} />
            <Row icon={Trash2} label={t('delete')} onClick={onDelete} danger />
          </>
        )}
      </div>
    </Sheet>
  );
}
