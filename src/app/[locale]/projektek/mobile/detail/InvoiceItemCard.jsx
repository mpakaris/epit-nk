'use client';

import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { LIMIT } from '@/lib/textLimits';
import AmountInput from '@/components/mobile/AmountInput';
import DecimalInput from '@/components/DecimalInput';
import { PROJ_BG, CAT_COLORS } from '../projectDetailShared';
import { DOWN_PAYMENTS_ENABLED } from '@/lib/constants';

const FLD = { height: 52, border: 0, borderRadius: 16, background: '#fff', padding: '0 14px', fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', outline: 'none', width: '100%', boxSizing: 'border-box', fontFamily: 'inherit' };
const ALL_UNITS = ['m²', 'm', 'fm', 'db', 'kg', 'l', 'zsák', 'csomag', 'm³', 'nap', 'h'];

/** One invoice being added: a photo or PDF with its total, or a line typed by hand. */
export default function InvoiceItemCard({ item, first, rooms, catOptions, onChange, onRemove, onPreview }) {
  const t = useTranslations('projectDetail');
  const tProj2 = useTranslations('projects');
  const { userCurrency } = useApp();
  const isManual = !item.file;
  const computedTotal = isManual ? Math.round((Number(item.qty) || 0) * (parseFloat(item.unitPrice) || 0)) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: first ? 0 : 16, borderTop: first ? 'none' : '1px solid #E5E3DC' }}>
      {item.status === 'processing' || item.status === 'pending' ? (
        <div style={{ height: 52, display: 'flex', alignItems: 'center', gap: 10, color: '#5A5F68' }}>
          <div style={{ width: 20, height: 20, border: `2.5px solid ${PROJ_BG}`, borderTopColor: 'transparent', borderRadius: 10, animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />
          <span style={{ fontSize: 14, fontWeight: 600 }}>{tProj2('processingOcr')}</span>
        </div>
      ) : (
        <>
          {/* Image + remove row */}
          {item.previewUrl && (
            <div style={{ position: 'relative' }}>
              {item.file?.type === 'application/pdf' ? (
                <button type="button" onClick={() => window.open(item.previewUrl, '_blank')}
                  style={{ width: '100%', height: 72, border: 'none', borderRadius: 14, background: '#FEE2E2', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px', cursor: 'pointer', textAlign: 'left' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#B91C1C" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="12" y2="17"/></svg>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#B91C1C' }}>{item.file?.name || 'document.pdf'}</span>
                </button>
              ) : (
                <button type="button" onClick={() => onPreview(item.previewUrl)}
                  style={{ width: '100%', height: 100, border: 'none', borderRadius: 14, overflow: 'hidden', background: '#F0EEE8', cursor: 'zoom-in', padding: 0 }}>
                  <img src={item.previewUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                </button>
              )}
              <button onClick={() => onRemove()} style={{ position: 'absolute', top: 8, right: 8, width: 30, height: 30, border: 0, borderRadius: 15, background: 'rgba(0,0,0,0.45)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
          )}

          {item.foreignCurrency && (
            <div style={{ padding: '8px 12px', borderRadius: 10, background: '#FFF1E0', color: '#8A4200', fontSize: 13, fontWeight: 600 }}>⚠ {tProj2('invoiceForeignCurrencyWarning')}</div>
          )}

              <>
                {/* Category chips — colour-coded per type */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {catOptions.map(c => {
                    const on  = item.category === c.id;
                    const cc  = CAT_COLORS[c.id] || CAT_COLORS.other;
                    return (
                      <button key={c.id} onClick={() => onChange({ category: c.id })} aria-pressed={on}
                        style={{ height: 36, padding: '0 14px', border: 'none', borderRadius: 18, fontSize: 13, fontWeight: 700, background: on ? cc.fg : '#fff', color: on ? '#fff' : '#5A5F68', cursor: 'pointer', boxShadow: on ? 'none' : '0 1px 3px rgba(0,0,0,0.08)' }}>
                        {c.label}
                      </button>
                    );
                  })}
                </div>

                {/* Description */}
                <input maxLength={LIMIT.line} type="text" placeholder={item.descriptionSuggestion || tProj2('invoiceDescription')} value={item.description} onChange={e => onChange({ description: e.target.value })}
                  style={FLD} />

                {isManual ? (
                  <>
                    {/* Qty stepper + unit chips */}
                    <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: 10, alignItems: 'start' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                        <button type="button" onClick={() => onChange({ qty: (Number(item.qty) || 0) + 1 })}
                          style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: PROJ_BG, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                        </button>
                        <DecimalInput value={item.qty} onValue={v => onChange({ qty: v })}
                          style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 22, fontWeight: 700, width: 72, textAlign: 'center', border: 0, background: 'transparent', outline: 'none', color: '#0E1116', padding: '8px 0' }} />
                        <button type="button" onClick={() => onChange({ qty: Math.max(0, (Number(item.qty) || 0) - 1) })}
                          style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#F1F1F3', color: '#0E1116', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {ALL_UNITS.map(u => (
                          <button key={u} type="button" onClick={() => onChange({ unit: u })}
                            style={{ height: 40, padding: '0 14px', border: 'none', borderRadius: 20, background: item.unit === u ? PROJ_BG : '#fff', color: item.unit === u ? '#fff' : '#5A5F68', fontSize: 13, fontWeight: 700, cursor: 'pointer', boxShadow: item.unit === u ? 'none' : '0 1px 3px rgba(0,0,0,0.08)' }}>
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Unit price + auto-calculated total */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{tProj2('unitPrice')}</span>
                        <div style={{ position: 'relative' }}>
                          <input type="number" inputMode="numeric" min="0" placeholder="0" value={item.unitPrice} onChange={e => onChange({ unitPrice: e.target.value })}
                            style={{ ...FLD, paddingRight: 42 }} />
                          <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: '#8A8F97', pointerEvents: 'none' }}>{userCurrency || 'HUF'}</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#5A5F68', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{tProj2('totalAmount')}</span>
                        <div style={{ position: 'relative', height: 52, borderRadius: 16, background: computedTotal > 0 ? '#E3E7EE' : '#F7F5EF', display: 'flex', alignItems: 'center', paddingLeft: 14, paddingRight: 42, boxSizing: 'border-box' }}>
                          <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: computedTotal > 0 ? PROJ_BG : '#B0ADA6', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {computedTotal > 0 ? computedTotal.toLocaleString('hu-HU') : '0'}
                          </span>
                          <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, fontWeight: 700, color: computedTotal > 0 ? PROJ_BG : '#B0ADA6', pointerEvents: 'none' }}>{userCurrency || 'HUF'}</span>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  /* Photo item — simple total amount field */
                  <AmountInput value={item.valueHuf} onChange={valueHuf => onChange({ valueHuf })} currency={userCurrency} style={{ ...FLD, fontSize: 28, fontWeight: 700 }} />
                )}

                {/* Section */}
                {rooms.length > 0 && (
                  <select value={item.roomId} onChange={e => onChange({ roomId: e.target.value })}
                    style={{ ...FLD, color: item.roomId ? 'var(--m-ink)' : '#8A8F97', cursor: 'pointer', appearance: 'none', WebkitAppearance: 'none' }}>
                    <option value="">{t('sectionGeneral')}</option>
                    {rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                )}

                {/* Invoice metadata */}
                <div style={{ borderTop: '1px solid #E5E3DC', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <input maxLength={LIMIT.code} type="text" placeholder={t('invoiceNumberPh')} value={item.invoiceNumber} onChange={e => onChange({ invoiceNumber: e.target.value })}
                    style={{ ...FLD, fontSize: 14 }} />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#5A5F68', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('kelteDatumField')}</span>
                      <input type="date" value={item.kelteDatum} onChange={e => onChange({ kelteDatum: e.target.value })} style={{ ...FLD, fontSize: 14, color: item.kelteDatum ? 'var(--m-ink)' : '#8A8F97' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#5A5F68', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t('fizetesiDatumField')}</span>
                      <input type="date" value={item.fizetesiDatum} onChange={e => onChange({ fizetesiDatum: e.target.value })} style={{ ...FLD, fontSize: 14, color: item.fizetesiDatum ? 'var(--m-ink)' : '#8A8F97' }} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {[
                      { id: 'eloleg', label: t('paymentTypeEloleg') },
                      { id: 'vegszamla', label: t('paymentTypeVegszamla') },
                      { id: 'reszlet', label: t('paymentTypeReszlet') },
                      { id: 'other', label: t('paymentTypeOther') },
                    ].filter(pt => DOWN_PAYMENTS_ENABLED || pt.id !== 'eloleg' || item.paymentType === 'eloleg').map(pt => {
                      const on = item.paymentType === pt.id;
                      return (
                        <button key={pt.id} type="button" onClick={() => onChange({ paymentType: on ? '' : pt.id })}
                          style={{ height: 34, padding: '0 12px', border: 'none', borderRadius: 17, fontSize: 12, fontWeight: 700, background: on ? PROJ_BG : '#fff', color: on ? '#fff' : '#5A5F68', cursor: 'pointer', boxShadow: on ? 'none' : '0 1px 3px rgba(0,0,0,0.08)' }}>
                          {pt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>

        </>
      )}
    </div>
  );
}
