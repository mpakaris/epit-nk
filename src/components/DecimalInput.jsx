'use client';

import { useState } from 'react';
import { isDecimalDraft, parseDecimal } from '@/lib/decimalInput';

/**
 * A number field that accepts "2.5" and "2,5". While typing it keeps the text as entered,
 * so a trailing decimal mark is not lost; a value set from outside (+/- buttons) wins.
 */
export default function DecimalInput({ value, onValue, onBlur, ...props }) {
  const [draft, setDraft] = useState(null);
  const typing = draft !== null && parseDecimal(draft) === Number(value || 0);

  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      value={typing ? draft : String(value || 0)}
      onChange={e => {
        const text = e.target.value;
        if (!isDecimalDraft(text)) return;
        setDraft(text);
        onValue(parseDecimal(text));
      }}
      onFocus={e => e.target.select()}
      onBlur={e => { setDraft(null); onBlur?.(e); }}
    />
  );
}
