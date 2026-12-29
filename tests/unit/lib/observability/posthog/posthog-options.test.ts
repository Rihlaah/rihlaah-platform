import { describe, expect, it, vi } from 'vitest';

import { buildPosthogOptions } from '@/lib/observability/posthog/posthog-options';
import {
  scrubPosthogEvent,
  scrubPosthogNetworkRequest,
  scrubPosthogUrl,
} from '@/lib/observability/posthog/posthog-url-scrub';

import type { CapturedNetworkRequest, CaptureResult, PostHog } from 'posthog-js';

const RAW = 'AbC_dEf-123';

describe('buildPosthogOptions', () => {
  const options = buildPosthogOptions('staging');

  it('sends everything through the same-origin proxy', () => {
    expect(options.api_host).toBe('/ingest');
    expect(options.ui_host).toBe('https://eu.posthog.com');
  });

  it('masks every input and the marked elements in a replay', () => {
    expect(options.session_recording?.maskAllInputs).toBe(true);
    expect(options.session_recording?.maskTextSelector).toBe('[data-ph-mask]');
    expect(options.session_recording?.blockClass).toBe('ph-no-capture');
  });

  it('captures exceptions and waits with the replay until a sign-in', () => {
    expect(options.capture_exceptions).toBe(true);
    expect(options.disable_session_recording).toBe(true);
  });

  it('keeps the cookie on the app host and sends no element text', () => {
    expect(options.cross_subdomain_cookie).toBe(false);
    expect(options.autocapture).toBe(false);
  });

  it('scrubs tokens before sending', () => {
    expect(options.before_send).toBe(scrubPosthogEvent);
    expect(options.session_recording?.maskCapturedNetworkRequestFn).toBe(
      scrubPosthogNetworkRequest,
    );
  });

  it('registers the environment as a super property once loaded', () => {
    const register = vi.fn();
    buildPosthogOptions('prod').loaded?.({ register } as unknown as PostHog);
    expect(register).toHaveBeenCalledWith({ environment: 'prod', surface: 'app' });
  });

  it('starts recording public pages at once, with their surface and organization', () => {
    const register = vi.fn();
    const publicOptions = buildPosthogOptions('prod', {
      surface: 'hajj',
      organizationSlug: 'celebrityhajj',
    });
    publicOptions.loaded?.({
      register,
      get_explicit_consent_status: () => 'pending',
    } as unknown as PostHog);

    expect(publicOptions.disable_session_recording).toBe(false);
    expect(register).toHaveBeenCalledWith({
      environment: 'prod',
      surface: 'hajj',
      organization_slug: 'celebrityhajj',
    });
  });
});

describe('scrubPosthogUrl', () => {
  it('masks the activation and reset token', () => {
    expect(scrubPosthogUrl(`https://app.rihlaah.com/activeren?token=${RAW}&x=1`)).toBe(
      'https://app.rihlaah.com/activeren?token=[redacted]&x=1',
    );
  });

  it('masks Supabase session tokens in the fragment', () => {
    expect(
      scrubPosthogUrl(`/reset-app#access_token=${RAW}&refresh_token=${RAW}&type=recovery`),
    ).toBe('/reset-app#access_token=[redacted]&refresh_token=[redacted]&type=recovery');
  });

  it('masks the booking ids of the Stripe and Mollie return pages', () => {
    expect(scrubPosthogUrl(`/booking/success?booking_id=${RAW}&session_id=cs_live_${RAW}`)).toBe(
      '/booking/success?booking_id=[redacted]&session_id=[redacted]',
    );
    expect(scrubPosthogUrl(`/booking/return?booking_id=${RAW}&payment_id=${RAW}`)).toBe(
      '/booking/return?booking_id=[redacted]&payment_id=[redacted]',
    );
  });

  it('masks the id of a pay link', () => {
    expect(scrubPosthogUrl(`https://book.rihlaah.com/pay/${RAW}?x=1`)).toBe(
      'https://book.rihlaah.com/pay/[redacted]?x=1',
    );
  });

  it('leaves other URLs alone', () => {
    expect(scrubPosthogUrl('/dashboard?tab=1')).toBe('/dashboard?tab=1');
  });
});

describe('scrubPosthogEvent', () => {
  it('scrubs the URL properties, person properties and replay meta events', () => {
    const event = {
      uuid: 'u',
      event: '$snapshot',
      properties: {
        $current_url: `https://app.rihlaah.com/activeren?token=${RAW}`,
        $is_identified: true,
        $snapshot_data: [
          { type: 4, data: { href: `https://app.rihlaah.com/activeren?token=${RAW}` } },
          { type: 3, data: { source: 1 } },
        ],
      },
      $set_once: { $initial_current_url: `/reset-password?token=${RAW}` },
    } as CaptureResult;

    const scrubbed = scrubPosthogEvent(event);

    expect(scrubbed?.properties.$current_url).toBe(
      'https://app.rihlaah.com/activeren?token=[redacted]',
    );
    expect(scrubbed?.properties.$is_identified).toBe(true);
    expect(scrubbed?.properties.$snapshot_data[0].data.href).toBe(
      'https://app.rihlaah.com/activeren?token=[redacted]',
    );
    expect(scrubbed?.$set_once?.$initial_current_url).toBe('/reset-password?token=[redacted]');
    expect(JSON.stringify(scrubbed)).not.toContain(RAW);
  });

  it('passes a dropped event through', () => {
    expect(scrubPosthogEvent(null)).toBeNull();
  });
});

describe('scrubPosthogNetworkRequest', () => {
  it('scrubs the recorded request URL', () => {
    const request = { name: `https://app.rihlaah.com/activeren?token=${RAW}` };
    expect(scrubPosthogNetworkRequest(request as CapturedNetworkRequest).name).toBe(
      'https://app.rihlaah.com/activeren?token=[redacted]',
    );
  });
});
