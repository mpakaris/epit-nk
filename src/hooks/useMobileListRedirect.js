'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import useMobile from '@/hooks/useMobile';
import { useApp } from '@/context/AppContext';

/**
 * The document lists are closed on mobile: the Pods on the dashboard replace them.
 * Desktop keeps them. To reopen a list, take this hook out of its page.
 */
export default function useMobileListRedirect() {
  const isMobile = useMobile();
  const router = useRouter();
  const {  } = useApp();

  useEffect(() => {
    if (isMobile) router.replace('/dashboard');
  }, [isMobile, router]);

  return isMobile;
}
