'use client';

import useMobile from '@/hooks/useMobile';
import PreCheckDetailDesktop from '../desktop/PreCheckDetailDesktop';
import PreCheckDetailMobile from './PreCheckDetailMobile';

export default function PreCheckDetailPage() {
  return useMobile() ? <PreCheckDetailMobile /> : <PreCheckDetailDesktop />;
}
