import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import {
  describeMollieConnectReason,
  MOLLIE_CONNECT_FALLBACK_MESSAGE,
  MOLLIE_NOT_READY_BANNER,
  mollieConnectReasonKey,
} from '@/lib/utils/mollie-connect-error-copy';
import {
  describeStripeConnectError,
  STRIPE_CONTINUE_BUTTON,
  STRIPE_INCOMPLETE_TITLE,
  STRIPE_NOT_READY_BANNER,
  STRIPE_READY_TITLE,
  stripeConnectErrorKey,
} from '@/lib/utils/stripe-connect-copy';

// Card #703: the Dutch payment copy lives in the nl catalog and must stay word for word.

const translate = dutchText('organization');

describe('payment copy in the nl catalog', () => {
  it('matches the Stripe constants', () => {
    expect(translate('payments.stripe.ready')).toBe(STRIPE_READY_TITLE);
    expect(translate('payments.stripe.incompleteTitle')).toBe(STRIPE_INCOMPLETE_TITLE);
    expect(translate('payments.stripe.continue')).toBe(STRIPE_CONTINUE_BUTTON);
    expect(translate('payments.banner.stripeNotReady')).toBe(STRIPE_NOT_READY_BANNER);
    for (const reason of ['session', 'other', null]) {
      expect(translate(stripeConnectErrorKey(reason))).toBe(describeStripeConnectError(reason));
    }
  });

  it('matches the Mollie reasons and banner', () => {
    expect(translate('payments.banner.mollieNotReady')).toBe(MOLLIE_NOT_READY_BANNER);
    expect(translate(mollieConnectReasonKey('unknown'))).toBe(MOLLIE_CONNECT_FALLBACK_MESSAGE);
    for (const reason of ['denied', 'state', 'exchange', 'no_profile', 'user']) {
      expect(translate(mollieConnectReasonKey(reason))).toBe(describeMollieConnectReason(reason));
    }
  });
});
