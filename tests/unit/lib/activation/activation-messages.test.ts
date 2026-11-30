import { describe, expect, it } from 'vitest';

import {
  activationErrorMessage,
  validateActivationPassword,
} from '@/lib/activation/activation-messages';

import type { ActivationErrorCode } from '@/lib/activation/activation-api';

const MIN_COPY_LENGTH = 10;
// 37 two-byte characters = 74 bytes, over bcrypt's 72-byte limit.
const TWO_BYTE_CHARACTER_COUNT = 37;
const OVERLONG_PASSWORD = 'é'.repeat(TWO_BYTE_CHARACTER_COUNT);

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

describe('validateActivationPassword', () => {
  it('requires 12 characters (production GoTrue minimum)', () => {
    expect(validateActivationPassword('elevenchars', 'elevenchars')).toContain('12');
    expect(validateActivationPassword('twelve-chars', 'twelve-chars')).toBeNull();
  });

  it('rejects a mismatching confirmation', () => {
    expect(validateActivationPassword('twelve-chars', 'twelve-charz')).toContain('niet overeen');
  });

  it('rejects more than 72 bytes', () => {
    expect(validateActivationPassword(OVERLONG_PASSWORD, OVERLONG_PASSWORD)).toContain('te lang');
  });
});
