'use client';

import { useEffect } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';

// Landing-page view: hajj_view {season}. No PII; a draft preview is not tracked.
export default function HajjViewTracker({
  seasonSlug,
  isPreview,
}: {
  seasonSlug: string;
  isPreview: boolean;
}) {
  useEffect(() => {
    if (isPreview) {
      return;
    }
    trackGaEvent('hajj_view', { season: seasonSlug });
  }, [seasonSlug, isPreview]);
  return null;
}
