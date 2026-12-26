// Labour, material and other: order, icons, labels and colours of survey items.
import { Package, Hammer, Wrench, Truck, MoreHorizontal } from 'lucide-react';

export const ITEM_TYPE_ORDER  = ['material', 'labour', 'equipment', 'transport', 'other'];

export const ITEM_TYPE_ICONS  = { material: Package, labour: Hammer, equipment: Wrench, transport: Truck, other: MoreHorizontal };

export const ITEM_TYPE_COLORS = {
  material:  { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  labour:    { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' },
  equipment: { bg: '#fffbeb', color: '#b45309', border: '#fde68a' },
  transport: { bg: '#faf5ff', color: '#7e22ce', border: '#e9d5ff' },
  other:     { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
};

export const ITEM_TYPE_LABEL_KEYS = { material: 'itemsTypeAnyag', labour: 'itemsTypeMunkadij', equipment: 'itemsTypeEszkozberles', transport: 'itemsTypeSzallitas', other: 'itemsTypeEgyeb' };

export function inferType(item) {
  if (item.entry_type && item.entry_type !== 'material') return item.entry_type;
  const u = (item.unit || '').toLowerCase();
  if (u === 'munkafázis' || u === 'munka') return 'labour';
  return item.entry_type || 'material';
}
