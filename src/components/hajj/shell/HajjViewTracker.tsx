'use client';

import { useEffect } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import {
  configureHajjTracker,
  trackHajjPageView,
} from '@/lib/services/hajj-analytics/hajj-tracker';

interface HajjViewTrackerProps {
  orgSlug: string;
  seasonSlug: string;
  isPreview: boolean;
  websiteHost: string | null;
}

// Landing-page view: hajj_view {season} for the organization's GA, page_view for our own analytics
// (card #687; it also sets up the tracker for the whole page). No PII; a draft preview is not
// tracked.
export default function HajjViewTracker({
  orgSlug,
  seasonSlug,
  isPreview,
  websiteHost,
}: HajjViewTrackerProps) {
  useEffect(() => {
    configureHajjTracker({ orgSlug, seasonSlug, isPreview, websiteHost });
    if (isPreview) {
      return;
    }
    trackGaEvent('hajj_view', { season: seasonSlug });
    trackHajjPageView();
  }, [orgSlug, seasonSlug, isPreview, websiteHost]);
  return null;
}
