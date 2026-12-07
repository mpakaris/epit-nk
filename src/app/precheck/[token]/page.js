import PreCheckClient from './PreCheckClient';

export default async function PreCheckPage({ params, searchParams }) {
  const { token } = await params;
  const { preview } = await searchParams;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const res = await fetch(`${baseUrl}/api/check/${token}`, { cache: 'no-store' });
  const data = await res.json();

  if (!res.ok) {
    const isSubmitted = data.error === 'already_submitted';
    return (
      <div style={{ minHeight: '100svh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0C2340', padding: '2rem' }}>
        <div style={{ maxWidth: 420, textAlign: 'center', color: '#fff' }}>
          <div style={{ width: 72, height: 72, borderRadius: 36, background: isSubmitted ? 'rgba(2,132,199,0.3)' : 'rgba(255,255,255,0.1)', margin: '0 auto 24px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {isSubmitted
              ? <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#93C5FD" strokeWidth="2.4" strokeLinecap="round"><path d="M5 12l5 5 9-10"/></svg>
              : <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="2.4" strokeLinecap="round"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>
            }
          </div>
          <h1 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: '1.6rem', fontWeight: 700, margin: '0 0 12px' }}>
            {isSubmitted ? 'Köszönjük a válaszokat!' : 'Ez a link már nem érvényes'}
          </h1>
          <p style={{ fontSize: '0.95rem', color: 'rgba(255,255,255,0.65)', lineHeight: 1.6, margin: 0 }}>
            {isSubmitted
              ? 'A kérdőívet már sikeresen kitöltötted. A szakember hamarosan felveszi veled a kapcsolatot.'
              : 'Ez a link lejárt vagy nem létezik. Kérj új linket a szakembertől.'}
          </p>
          <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.3)', marginTop: 32 }}>OkosSzaki · okosszaki.hu</p>
        </div>
      </div>
    );
  }

  return <PreCheckClient preCheck={data} token={token} preview={preview === '1'} />;
}
