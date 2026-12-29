'use client';

import { useTranslations } from 'next-intl';

import { useLocalDay } from '@/hooks/useLocalDay';

import type { HajjSkipReason } from '@/lib/services/hajj-package-request/bulk-request';

/** Card #764: why a customer gets no mail. */
export default function HajjSkipReasonText({
  reason,
  askedAt = null,
}: {
  reason: HajjSkipReason;
  askedAt?: string | null;
}) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const date = useLocalDay()(askedAt);
  return translate(`reason.${reason}`, { date });
}
