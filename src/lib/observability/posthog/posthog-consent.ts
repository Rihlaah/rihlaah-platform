import type { AnalyticsConsent } from '@/lib/consent/analytics-consent';
import type { PostHog } from 'posthog-js';

type ConsentingPosthog = Pick<
  PostHog,
  'get_explicit_consent_status' | 'opt_in_capturing' | 'opt_out_capturing'
>;

// Card #670: PostHog keeps its own record of the choice. Our cookie is the truth,
// so PostHog is brought in line with it on every page load and every click.
export function applyPosthogConsent(
  instance: ConsentingPosthog,
  choice: AnalyticsConsent | null,
): void {
  const status = instance.get_explicit_consent_status();
  if (choice === 'accepted') {
    if (status !== 'granted') {
      instance.opt_in_capturing({ captureEventName: false });
    }
    return;
  }
  // Without a choice, only a yes that outlived our cookie has to be undone.
  if (status === 'granted' || (choice === 'rejected' && status !== 'denied')) {
    instance.opt_out_capturing();
  }
}
