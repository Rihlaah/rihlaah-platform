'use client';

import { useRouter } from 'next/navigation';

import { type AdminSecondFactorGap, messageForGap } from '@/lib/auth/admin-second-factor';
import { supabase } from '@/lib/supabase/client';

const ADMIN_APP_URL = process.env.NEXT_PUBLIC_ADMIN_URL?.trim().replace(/\/+$/, '') ?? '';
const LINK_CLASS = 'font-medium underline hover:text-red-800';

/** Names the cause when admin 2FA enforcement keeps an admin out (card #691). */
export default function AdminSecondFactorNotice({ gap }: { gap: AdminSecondFactorGap }) {
  const router = useRouter();
  const signOutAndReturn = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };
  return (
    <div
      role="alert"
      className="mt-4 space-y-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
    >
      <p>{messageForGap(gap)}</p>
      <p className="flex gap-4">
        {gap === 'setup' && ADMIN_APP_URL && (
          <a href={ADMIN_APP_URL} className={LINK_CLASS}>
            Naar de beheer-app
          </a>
        )}
        <button type="button" onClick={() => void signOutAndReturn()} className={LINK_CLASS}>
          Uitloggen
        </button>
      </p>
    </div>
  );
}
