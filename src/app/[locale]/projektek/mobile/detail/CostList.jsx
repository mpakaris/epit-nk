'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { formatMoney, formatDate } from '@/lib/constants';
import { CARD_SHADOW } from '@/lib/mobileShadow';
import { costRows, filterCosts } from '@/lib/projectCosts';
import { LIMIT } from '@/lib/textLimits';
import { PROJ_BG, CAT_COLORS } from '../projectDetailShared';

/** Everything that counts as a cost: invoices (open on tap) and labour entries (shown only). */
export default function CostList({ invoices, labour, isCollective, showPending, userCurrency, onOpen }) {
  const t = useTranslations('projectDetail');
  const tProj = useTranslations('projects');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(null);
  const [uploader, setUploader] = useState(null);
  const [showCount, setShowCount] = useState(5);

  const all = useMemo(() => costRows(invoices, labour), [invoices, labour]);
  const rows = useMemo(() => filterCosts(all, { search, category, uploader }), [all, search, category, uploader]);
  const uploaders = useMemo(() => [...new Set(all.map(row => row.uploader_name).filter(Boolean))], [all]);
  const isEmpty = all.length === 0;
  const filterBy = (set, value) => { set(value); setShowCount(5); };

  const CAT_LABEL = {
    material: tProj('catMaterial'), labour: tProj('catLabour'), equipment: tProj('catTools'),
    delivery: tProj('catDelivery'), parking: tProj('catParking'), other: tProj('catOther'),
  };

  return (
    <div style={{ background: '#fff', borderRadius: 20, boxShadow: CARD_SHADOW, overflow: 'hidden', color: 'var(--m-ink)', padding: isEmpty ? '0 16px' : '8px 16px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      {isEmpty ? (
        <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68', display: 'block', textAlign: 'center', padding: '16px 0' }}>{t('noInvoices')}</span>
      ) : (
          <>
            {/* Search */}
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#8A8F97', display: 'flex', pointerEvents: 'none' }} aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 11a7 7 0 1014 0 7 7 0 10-14 0M20 20l-4-4"/></svg>
              </span>
              <input maxLength={LIMIT.search}
                type="search"
                value={search}
                onChange={e => filterBy(setSearch, e.target.value)}
                placeholder={tProj('invoiceSearch')}
                style={{ width: '100%', boxSizing: 'border-box', height: 44, border: 'none', borderRadius: 22, background: '#fff', paddingLeft: 36, paddingRight: 12, fontSize: 14, fontWeight: 500, color: 'var(--m-ink)', outline: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
              />
            </div>

            {/* Category filter chips */}
            <div className="scroll-x-hidden" style={{ display: 'flex', gap: 6, paddingBottom: 2 }}>
                {[null, ...Object.keys(CAT_LABEL)].map(cat => {
                  const on = category === cat;
                  const cc = cat ? CAT_COLORS[cat] || CAT_COLORS.other : null;
                  return (
                    <button key={cat ?? 'all'} type="button" onClick={() => filterBy(setCategory, cat)}
                      style={{ flexShrink: 0, height: 32, padding: '0 12px', border: 'none', borderRadius: 16, background: on ? (cc?.fg || PROJ_BG) : '#fff', color: on ? '#fff' : '#4A4F57', fontSize: 12, fontWeight: 700, cursor: 'pointer', boxShadow: on ? 'none' : '0 2px 8px rgba(0,0,0,0.08)' }}>
                      {cat ? CAT_LABEL[cat] : tProj('filterAll')}
                    </button>
                  );
                })}
              </div>

            {/* Uploader filter chips — collective only, when >1 person */}
            {isCollective && uploaders.length > 1 && (
              <div className="scroll-x-hidden" style={{ display: 'flex', gap: 6, paddingBottom: 2 }}>
                {[null, ...uploaders].map(name => {
                  const on = uploader === name;
                  return (
                    <button key={name ?? 'all'} type="button" onClick={() => filterBy(setUploader, name)}
                      style={{ flexShrink: 0, height: 32, padding: '0 12px', border: 'none', borderRadius: 16, background: on ? PROJ_BG : '#fff', color: on ? '#fff' : '#4A4F57', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, boxShadow: on ? 'none' : '0 2px 8px rgba(0,0,0,0.08)' }}>
                      {!name && (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M8 8a4 4 0 108 0 4 4 0 10-8 0M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>
                      )}
                      {name ?? tProj('filterAll')}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Invoice list — 5 newest, then "show more" */}
            {rows.length === 0 ? (
              <span style={{ fontSize: 13, fontWeight: 600, color: '#8A8F97', display: 'block', textAlign: 'center', padding: '16px 0' }}>{t('noInvoices')}</span>
            ) : <div className="scroll-x-hidden" style={{ display: 'flex', flexDirection: 'column' }}>{rows.slice(0, showCount).map(inv => {
              const cc = CAT_COLORS[inv.category] || CAT_COLORS.other;
              const subtitle = [
                CAT_LABEL[inv.category],
                inv.date ? formatDate(inv.date) : null,
                isCollective && inv.uploader_name ? inv.uploader_name : null,
              ].filter(Boolean).join(' · ');
              return (
                <article key={inv.id}>
                  <button
                    type="button"
                    disabled={inv.isLabour}
                    onClick={() => onOpen(inv)}
                    style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px', border: 0, background: 'transparent', textAlign: 'left', cursor: inv.isLabour ? 'default' : 'pointer', borderRadius: 12 }}
                  >
                    <span style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 12, background: cc.bg, color: cc.fg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M7 3h7l4 4v14H7zM14 3v5h4"/></svg>
                    </span>
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <b style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--m-ink)' }}>{inv.description || '—'}</b>
                        {showPending && inv.is_approved === false && (
                          <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, background: '#FEF3C7', color: '#92400E', borderRadius: 6, padding: '1px 6px' }}>{t('pendingApprovalBadge')}</span>
                        )}
                        {inv.sent_to_client_at && (
                          <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, background: '#D1FAE5', color: '#065F46', borderRadius: 6, padding: '1px 6px' }}>{t('invoiceAlreadySent')}</span>
                        )}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 500, color: '#9A9690', marginTop: 1 }}>{subtitle}</span>
                    </span>
                    <b style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontWeight: 700, letterSpacing: '-0.02em', fontSize: 13, flexShrink: 0, color: 'var(--m-ink)', marginLeft: 16 }}>{formatMoney(Number(inv.value_huf || 0), userCurrency)}</b>
                  </button>
                </article>
              );
            })}</div>}
            {rows.length > showCount && (
              <button onClick={() => setShowCount(n => n + 10)} style={{ width: '100%', height: 40, border: 0, borderRadius: 20, background: 'rgba(38,50,72,0.07)', color: PROJ_BG, fontSize: 13, fontWeight: 700, cursor: 'pointer', marginTop: 4 }}>
                {t('showMoreInvoices', { count: rows.length - showCount })}
              </button>
            )}
          </>
      )}
    </div>
  );
}
