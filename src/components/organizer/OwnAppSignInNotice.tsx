'use client';

import { useTranslations } from 'next-intl';

import { useOwnAppName } from '@/hooks/queries/useOwnAppName';

interface OwnAppSignInNoticeProps {
  organizationId: string | null | undefined;
  className?: string;
}

function renderAppName(chunks: React.ReactNode) {
  return <bdi className="font-medium">{chunks}</bdi>;
}

/**
 * Card #817: tells the staff of a company with its own app where begeleiders and
 * pilgrims sign in. Renders nothing for a company without one.
 */
export default function OwnAppSignInNotice({
  organizationId,
  className = 'mb-6',
}: OwnAppSignInNoticeProps) {
  const translate = useTranslations('organizerUsers.ownApp');
  const { data: appName } = useOwnAppName(organizationId);
  if (!appName) {
    return null;
  }
  return (
    <p
      className={`${className} rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700`}
      data-testid="own-app-sign-in-notice"
    >
      {translate.rich('signIn', { appName, app: renderAppName })}
    </p>
  );
}
