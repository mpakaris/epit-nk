import { jsonLdText } from '@/lib/seo';

// Business data for search engines. The one place outside the landing page that writes raw text
// into the page: it is JSON with every "<" escaped, so nothing in it can close the tag.
export default function JsonLd({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />;
}
