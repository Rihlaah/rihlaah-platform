'use client';

import { useTranslations } from 'next-intl';

interface VersionConflictNoticeProps {
  buttonColor: string;
}

/** Card #647: the booking changed while the form was open (BOOKING_VERSION_CONFLICT). */
export default function VersionConflictNotice({ buttonColor }: VersionConflictNoticeProps) {
  const translate = useTranslations('public.completeProfile.versionConflict');
  const translateApiError = useTranslations('bookings.apiErrors');
  return (
    <div
      role="alert"
      data-testid="version-conflict-notice"
      className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-6 shadow-lg"
    >
      <p className="mb-4 text-lg font-medium text-gray-900">
        {translateApiError('BOOKING_VERSION_CONFLICT')}
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-lg px-6 py-3 font-semibold text-white"
        style={{ backgroundColor: buttonColor }}
      >
        {translate('reload')}
      </button>
    </div>
  );
}
