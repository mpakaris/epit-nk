'use client';

import { Package } from 'lucide-react';
import { formatHUF } from './pricingDbShared';

export function ProductCard({ product }) {
  const src = product.pricing_sources;
  return (
    <a
      href={product.product_url}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        background: '#fff', borderRadius: 16, border: '1px solid #EDEBE5',
        overflow: 'hidden', display: 'flex', flexDirection: 'column',
        textDecoration: 'none', color: 'inherit', cursor: 'pointer',
        transition: 'box-shadow 0.15s, border-color 0.15s',
      }}
      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.10)'; e.currentTarget.style.borderColor = '#C8C5BF'; }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.borderColor = '#EDEBE5'; }}
    >
      <div style={{
        height: 148, background: '#F5F5F5',
        display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
      }}>
        {product.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image_url}
            alt={product.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={e => { e.target.style.display = 'none'; }}
          />
        ) : (
          <Package size={36} color="#C0BDBA" />
        )}
      </div>
      <div style={{ padding: '10px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
          <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#5A5F68' }}>
            {src?.name || src?.slug || '—'}
          </span>
          {product.in_stock === true && (
            <span style={{ fontSize: 10, fontWeight: 700, color: '#0A7F72', background: '#E6F4F2', padding: '1px 6px', borderRadius: 8, whiteSpace: 'nowrap' }}>In stock</span>
          )}
          {product.in_stock === false && (
            <span style={{ fontSize: 10, fontWeight: 700, color: '#B8456B', background: '#FAE9EF', padding: '1px 6px', borderRadius: 8, whiteSpace: 'nowrap' }}>Order</span>
          )}
        </div>

        <p style={{ fontSize: 12, fontWeight: 600, color: '#0E1116', lineHeight: 1.4, margin: 0, flex: 1 }}>
          {product.name}
        </p>

        {product.brand && (
          <p style={{ fontSize: 11, color: '#5A5F68', margin: 0 }}>{product.brand}</p>
        )}

        <div style={{ marginTop: 4 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: '#0E1116' }}>
            {formatHUF(product.price_brutto)}
          </span>
          <span style={{ fontSize: 11, color: '#5A5F68', marginLeft: 3 }}>
            / {product.price_unit}
          </span>
        </div>
        {product.price_netto && (
          <p style={{ fontSize: 10, color: '#8A8F98', margin: 0 }}>
            Nettó: {formatHUF(product.price_netto)}
          </p>
        )}

        <span style={{ fontSize: 10, color: '#8A8F98', background: '#F0F0F2', padding: '1px 6px', borderRadius: 6, alignSelf: 'flex-start', marginTop: 4 }}>
          {product.category}
        </span>
      </div>
    </a>
  );
}
