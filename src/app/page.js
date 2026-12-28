import { cookies } from 'next/headers';
import HomeClient from '@/components/HomeClient';
import JsonLd from '@/components/JsonLd';
import { SITE_URL } from '@/lib/seo';

const title = 'okosszaki. – Felmérés, árajánlat és projekt egy helyen';
const description = 'Alkalmazás szakiknak: felmérés, árajánlat, projektkövetés, költségek és ügyfélportál telefonról.';

export const metadata = {
  title, description,
  alternates: { canonical: `${SITE_URL}/` },
  openGraph: { title, description, url: `${SITE_URL}/`, type: 'website', siteName: 'OkosSzaki', locale: 'hu_HU', images: [`${SITE_URL}/icons/icon-512.png`] },
};

const business = {
  '@context': 'https://schema.org', '@type': 'SoftwareApplication',
  name: 'OkosSzaki', url: `${SITE_URL}/`, description,
  applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
};

export default async function Page() {
  const signedIn = (await cookies()).getAll().some(c => /^sb-.+-auth-token/.test(c.name));
  return (
    <>
      <JsonLd data={business} />
      <HomeClient prerender={!signedIn} />
    </>
  );
}
