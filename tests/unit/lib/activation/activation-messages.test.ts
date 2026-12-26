import { describe, expect, it } from 'vitest';

import { activationErrorMessage } from '@/lib/activation/activation-messages';

import type { ActivationErrorCode } from '@/lib/activation/activation-api';

const MIN_COPY_LENGTH = 10;

const ALL_CODES: ActivationErrorCode[] = [
  'invalid_request',
  'method_not_allowed',
  'rate_limited',
  'weak_password',
  'token_not_usable',
  'invalid_token',
  'token_still_valid',
  'already_activated',
  'user_not_found',
  'unauthorized',
  'forbidden',
  'send_failed',
  'account_pages_missing',
  'internal_error',
  'network_error',
];

describe('activationErrorMessage', () => {
  it.each(ALL_CODES)('has Dutch copy for %s', (code) => {
    const message = activationErrorMessage(code);
    expect(message.length).toBeGreaterThan(MIN_COPY_LENGTH);
    expect(message).not.toContain(code);
  });

  it('tells the user to wait 15 minutes when rate limited', () => {
    expect(activationErrorMessage('rate_limited')).toContain('15 minuten');
  });
});
