import { getTranslations } from 'next-intl/server';
import PreCheckClient from './PreCheckClient';

export const dynamic = 'force-dynamic';

export default async function PreCheckPage({ params, searchParams }) {
  const { token } = await params;
  const { preview } = await searchParams;
  const t = await getTranslations({ locale: 'hu', namespace: 'preCheck' });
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="https://media3.giphy.com/media/8Fxlp25ov2RCGwye9I/giphy.gif" alt="" aria-hidden="true"
                style={{ width: 240, height: 'auto', borderRadius: 16, display: 'block', margin: '0 auto 28px' }} />
              <h1 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: '1.6rem', fontWeight: 700, margin: '0 0 12px' }}>{t('publicSubmittedTitle')}</h1>
              <p style={{ fontSize: '0.95rem', color: 'rgba(255,255,255,0.65)', lineHeight: 1.6, margin: 0 }}>{t('publicSubmittedBody')}</p>
            </>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="https://media2.giphy.com/media/Ql7nwJxM9Yrpm/giphy.gif" alt="" aria-hidden="true"
                style={{ width: 240, height: 'auto', borderRadius: 16, display: 'block', margin: '0 auto 28px' }} />
              <h1 style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: '1.6rem', fontWeight: 700, margin: '0 0 12px' }}>{t('publicExpiredTitle')}</h1>
              <p style={{ fontSize: '0.95rem', color: 'rgba(255,255,255,0.65)', lineHeight: 1.6, margin: 0 }}>{t('publicExpiredBody')}</p>
            </>
          )}
          <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.3)', marginTop: 32 }}>{t('publicFooter')}</p>
        </div>
      </div>
    );
  }

  return <PreCheckClient preCheck={data} token={token} preview={preview === '1'} />;
}
