'use client';

import { useTranslations } from 'next-intl';

const LABELS = { newest: 'sortNewest', oldest: 'sortOldest', az: 'sortAZ', za: 'sortZA', highest: 'sortHighest', lowest: 'sortLowest' };

export const BASE_SORTS = ['newest', 'oldest', 'az', 'za'];

/** Sorts a copy of `list`. `title` and `date` read an item; `value` is needed for highest and lowest. */
export function sortList(list, sort, { title, date, value }) {
  const time = (x) => new Date(date(x) || 0).getTime();
  const compare = {
    az: (a, b) => (title(a) || '').localeCompare(title(b) || '', 'hu'),
    za: (a, b) => (title(b) || '').localeCompare(title(a) || '', 'hu'),
    oldest: (a, b) => time(a) - time(b),
    newest: (a, b) => time(b) - time(a),
    highest: (a, b) => value(b) - value(a),
    lowest: (a, b) => value(a) - value(b),
  }[sort];
  return [...list].sort(compare);
}

export default function SortSelect({ value, onChange, options = BASE_SORTS }) {
  const t = useTranslations('mobilePods');
  return (
    <select className="dk-input dk-sort" value={value} onChange={e => onChange(e.target.value)} aria-label={t('sortLabel')}>
      {options.map(key => <option key={key} value={key}>{t(LABELS[key])}</option>)}
    </select>
  );
}
