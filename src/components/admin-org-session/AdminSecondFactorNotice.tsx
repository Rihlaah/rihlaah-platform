'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { adminGapKey, type AdminSecondFactorGap } from '@/lib/auth/admin-second-factor';
import { clearRecordedActivity } from '@/lib/auth/session-limits/browser-activity';
import { supabase } from '@/lib/supabase/client';

const ADMIN_APP_URL = process.env.NEXT_PUBLIC_ADMIN_URL?.trim().replace(/\/+$/, '') ?? '';
const LINK_CLASS = 'font-medium underline hover:text-red-800';

/** Names the cause when admin 2FA enforcement keeps an admin out (card #691). */
export default function AdminSecondFactorNotice({ gap }: { gap: AdminSecondFactorGap }) {
  const router = useRouter();
  const translate = useTranslations('auth');
  const translateNavigation = useTranslations('navigation.user');
  const signOutAndReturn = async () => {
    await supabase.auth.signOut();
    clearRecordedActivity();
    router.push('/login');
  };
  return (
    <div
      role="alert"
      className="mt-4 space-y-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
    >
      <p>{translate(adminGapKey(gap))}</p>
      <p className="flex gap-4">
        {gap === 'setup' && ADMIN_APP_URL && (
          <a href={ADMIN_APP_URL} className={LINK_CLASS}>
            {translate('adminSecondFactor.toAdminApp')}
          </a>
        )}
        <button type="button" onClick={() => void signOutAndReturn()} className={LINK_CLASS}>
          {translateNavigation('signOut')}
        </button>
      </p>
    </div>
  );
}
