'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useApp } from '@/context/AppContext';

export default function RoomEditorPage() {
  const { id } = useParams();
  const router  = useRouter();
  const {  } = useApp();

  useEffect(() => {
    router.replace(`/felmeres/${id}`);
  }, [id, router]);

  return null;
}
