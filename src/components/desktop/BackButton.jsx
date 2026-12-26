'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowLeft } from 'lucide-react';

/**
 * The back arrow in the title of every page but the dashboard. Goes one step back;
 * on a page opened directly (a link, a reload) there is no step, so it leads to the dashboard.
 */
export default function BackButton({ home }) {
  const t = useTranslations('common');
  const router = useRouter();
  const pathname = usePathname();
  const first = useRef(pathname);
  const moved = useRef(false);

  useEffect(() => {
    if (pathname !== first.current) moved.current = true;
  }, [pathname]);

  if (pathname.endsWith('/dashboard')) return null;

  return (
    <button type="button" className="dk-home" aria-label={t('back')} onClick={() => (moved.current ? router.back() : router.push(home))}>
      <ArrowLeft size={22} aria-hidden="true" />
    </button>
  );
}
