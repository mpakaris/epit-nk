'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { REVIEW_I18N } from '@/lib/landingI18n';

const box = { boxSizing: 'border-box', width: '100%', border: '1.5px solid var(--border-subtle)', borderRadius: 14, padding: '12px 14px', fontSize: 16, fontFamily: 'inherit', background: '#fff' };

export default function ReviewPage() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);      // { locale, contractor, done } or { invalid }
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [publish, setPublish] = useState(false);
  const [state, setState] = useState('form');  // form | sending | sent | failed

  useEffect(() => {
    fetch(`/api/aftersales/review/${token}`)
      .then(async r => setInfo(r.ok ? await r.json() : { invalid: true }))
      .catch(() => setInfo({ invalid: true }));
  }, [token]);

  if (!info) return null;
  const t = REVIEW_I18N[info.locale] || REVIEW_I18N.hu;

  const submit = async (e) => {
    e.preventDefault();
    setState('sending');
    const res = await fetch(`/api/aftersales/review/${token}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rating, text, name, publish }),
    }).catch(() => null);
    setState(res?.ok || res?.status === 409 ? 'sent' : 'failed');
  };

  const message = info.invalid ? t.invalid : info.done ? t.done : state === 'sent' ? t.thanks : null;

  return (
    <main style={{ maxWidth: 480, margin: '0 auto', padding: '32px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {message ? <p role="status" style={{ fontSize: 18, fontWeight: 700, textAlign: 'center' }}>{message}</p> : (
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>{t.title(info.contractor)}</h1>
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', gap: 4 }}>
            <legend style={{ fontSize: 14, fontWeight: 700 }}>{t.rating}</legend>
            {[1, 2, 3, 4, 5].map(n => (
              <button key={n} type="button" aria-label={`${n}/5`} aria-pressed={rating === n} onClick={() => setRating(n)}
                style={{ width: 52, height: 52, border: 0, background: 'transparent', fontSize: 34, cursor: 'pointer', color: n <= rating ? 'var(--warning)' : 'var(--border-subtle)' }}>★</button>
            ))}
          </fieldset>
          <textarea required maxLength={1000} rows={5} value={text} onChange={e => setText(e.target.value)} aria-label={t.text} placeholder={t.text} style={{ ...box, resize: 'vertical' }} />
          <input maxLength={80} value={name} onChange={e => setName(e.target.value)} aria-label={t.name} placeholder={t.name} style={box} />
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, minHeight: 44 }}>
            <input type="checkbox" checked={publish} onChange={e => setPublish(e.target.checked)} style={{ width: 22, height: 22, flexShrink: 0 }} />
            {t.publish}
          </label>
          {state === 'failed' && <p role="alert" style={{ color: 'var(--danger)', margin: 0 }}>{t.failed}</p>}
          <button type="submit" disabled={!rating || !text.trim() || state === 'sending'}
            style={{ minHeight: 56, border: 0, borderRadius: 28, background: 'var(--text-primary)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', opacity: !rating || !text.trim() ? 0.45 : 1 }}>
            {t.send}
          </button>
        </form>
      )}
    </main>
  );
}
