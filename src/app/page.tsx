'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';

export default function Home() {
  const router = useRouter();
  const translate = useTranslations('common.status');

  // `/` renders nothing but a splash while it dispatches, so it forwards with
  // `replace` — leaving it in the back-stack makes Back re-dispatch instead of
  // leaving the app (Trello #108).
  useEffect(() => {
    const checkAuth = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      router.replace(user ? '/dashboard' : '/login');
    };

    checkAuth();
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <div className="text-center">
        <Logo size="2xl" showTagline={true} className="mb-4" />
        <p className="text-gray-500">{translate('loading')}</p>
      </div>
    </div>
  );
}
