// Titles, descriptions and business data that search engines and link previews read.
export const SITE_URL = 'https://www.okosszaki.hu';

const clip = (text, max = 155) => {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, max).replace(/\s+\S*$/, '')}…`;
};

function facts({ website, sections }) {
  const content = type => sections.find(s => s.section_type === type)?.content || {};
  return {
    name: website.owner_name || website.slug,
    trade: website.trade?.name_hu || '',
    city: website.city || '',
    url: `${SITE_URL}/pro/${website.slug}`,
    hero: content('hero'), about: content('about'), contact: content('contact'), area: content('service_area'),
    services: (content('services').items || []).map(i => i.title).filter(Boolean),
  };
}

/** e.g. "Kócs Nándor – vízszerelő, Szőlősgyörök" */
export function websiteMetadata(data) {
  const f = facts(data);
  const what = [f.trade.toLocaleLowerCase('hu'), f.city].filter(Boolean).join(', ');
  const title = what ? `${f.name} – ${what}` : f.name;
  const description = clip(f.hero.subtitle || f.about.text || [title, f.services.join(', '), 'Kérj ajánlatot közvetlenül.'].filter(Boolean).join('. '));
  const image = f.hero.hero_image_url || f.about.photo_url;
  return {
    title, description,
    alternates: { canonical: f.url },
    openGraph: { title, description, url: f.url, type: 'website', siteName: 'OkosSzaki', locale: 'hu_HU', ...(image && { images: [image] }) },
  };
}

/** Schema.org block. Only what the page itself shows: the phone number is a Premium detail. */
export function websiteJsonLd(data) {
  const f = facts(data);
  const { description } = websiteMetadata(data);
  const image = f.hero.hero_image_url || f.about.photo_url;
  const phone = data.website.is_premium ? f.contact.phone : null;
  return {
    '@context': 'https://schema.org',
    '@type': 'HomeAndConstructionBusiness',
    name: f.name, url: f.url, description,
    ...(image && { image }),
    ...(phone && { telephone: phone }),
    ...(f.city && { address: { '@type': 'PostalAddress', addressLocality: f.city, addressCountry: 'HU' } }),
    ...(f.area.lat && f.area.lng && { areaServed: { '@type': 'GeoCircle', geoMidpoint: { '@type': 'GeoCoordinates', latitude: f.area.lat, longitude: f.area.lng }, geoRadius: (f.area.radius_km || 0) * 1000 } }),
    ...((f.services.length || f.trade) && { knowsAbout: f.services.length ? f.services : [f.trade] }),
  };
}

/** For a <script type="application/ld+json">: "<" is escaped so that no text can close the tag. */
export const jsonLdText = value => JSON.stringify(value).replace(/</g, '\\u003c');
