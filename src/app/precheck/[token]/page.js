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
        <div style={{ maxWidth: 380, textAlign: 'center', color: '#fff' }}>
          {isSubmitted ? (
            <>
              <div style={{ width: 72, height: 72, borderRadius: 36, background: 'rgba(2,132,199,0.3)', margin: '0 auto 24px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#93C5FD" strokeWidth="2.4" strokeLinecap="round"><path d="M5 12l5 5 9-10"/></svg>
              </div>
              <h1 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: '1.6rem', fontWeight: 700, margin: '0 0 12px' }}>Köszönjük a válaszokat!</h1>
              <p style={{ fontSize: '0.95rem', color: 'rgba(255,255,255,0.65)', lineHeight: 1.6, margin: 0 }}>A kérdőívet már sikeresen kitöltötted. A szakember hamarosan felveszi veled a kapcsolatot.</p>
            </>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="https://media2.giphy.com/media/Ql7nwJxM9Yrpm/giphy.gif" alt="" aria-hidden="true"
                style={{ width: 240, height: 'auto', borderRadius: 16, marginBottom: 28, display: 'block', margin: '0 auto 28px' }} />
              <h1 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: '1.6rem', fontWeight: 700, margin: '0 0 12px' }}>Hoppá, itt már semmi nincs…</h1>
              <p style={{ fontSize: '0.95rem', color: 'rgba(255,255,255,0.65)', lineHeight: 1.6, margin: 0 }}>Ez a link lejárt vagy már nem érvényes. Kérj új linket a szakembertől.</p>
            </>
          )}
          <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.3)', marginTop: 32 }}>OkosSzaki · okosszaki.hu</p>
        </div>
      </div>
    );
  }

  return <PreCheckClient preCheck={data} token={token} preview={preview === '1'} />;
}
