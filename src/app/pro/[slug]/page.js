import { notFound } from 'next/navigation';
import { cache } from 'react';
import { loadPublishedWebsite } from '@/lib/publicWebsite';
import { websiteMetadata, websiteJsonLd } from '@/lib/seo';
import JsonLd from '@/components/JsonLd';
import ProPage from './ProPage';

export const dynamic = 'force-dynamic';

const load = cache(loadPublishedWebsite);

const isPreview = async searchParams => (await searchParams)?.preview === '1';

export async function generateMetadata({ params, searchParams }) {
  if (await isPreview(searchParams)) return { robots: { index: false, follow: false } };
  const data = await load((await params).slug);
  return data ? websiteMetadata(data) : {};
}

export default async function Page({ params, searchParams }) {
  // A draft is only for its owner: the browser asks the API, which checks who is signed in
  if (await isPreview(searchParams)) return <ProPage />;
  const data = await load((await params).slug);
  if (!data) notFound();
  return (
    <>
      <JsonLd data={websiteJsonLd(data)} />
      <ProPage initialData={data} />
    </>
  );
}
