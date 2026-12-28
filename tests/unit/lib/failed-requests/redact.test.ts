import { describe, expect, it } from 'vitest';

import {
  isSensitiveName,
  REDACTED,
  redactEntries,
  redactText,
  redactValue,
} from '@/lib/observability/failed-requests/redact';

describe('isSensitiveName', () => {
  it.each([
    'password',
    'newPassword',
    'password_confirmation',
    'passwd',
    'pwd',
    'wachtwoord',
    'token',
    'completion_token',
    'x-draft-token',
    'clientSecret',
    'Authorization',
    'cookie',
    'api_key',
    'apiKey',
    'API-Key',
    'otp',
    'otpCode',
    'totp_code',
    'mfa_code',
    'mfa',
    'recovery_code',
    'cvc',
    'cardNumber',
    'card_number',
  ])('hides %s', (name) => {
    expect(isSensitiveName(name)).toBe(true);
  });

  it.each([
    'passport_number',
    'passport_path',
    'passportExpiry',
    'passportCopy',
    'slot_price',
    'shotPath',
    'email',
    'code',
    'postal_code',
    'booking_pilgrim_id',
  ])('keeps %s', (name) => {
    expect(isSensitiveName(name)).toBe(false);
  });
});

describe('redactValue', () => {
  it('redacts at any depth and keeps passport fields', () => {
    const body = {
      pilgrims: [{ passport_number: 'NX123', passport_path: 'a/b.jpg', password: 'hunter2' }],
      auth: { token: { value: 'abc' } },
    };

    expect(redactValue(body)).toEqual({
      pilgrims: [{ passport_number: 'NX123', passport_path: 'a/b.jpg', password: REDACTED }],
      auth: { token: REDACTED },
    });
  });

  it('masks a token inside a link that is a value', () => {
    expect(redactValue({ activationUrl: 'https://x.test/activeren?token=abc&lang=nl' })).toEqual({
      activationUrl: `https://x.test/activeren?token=${REDACTED}&lang=nl`,
    });
  });
});

describe('redactEntries', () => {
  it('turns a repeated name into a list and hides sensitive ones', () => {
    const params = new URLSearchParams('tag=a&tag=b&token=abc&passport_number=NX1');

    expect(redactEntries(params)).toEqual({
      tag: ['a', 'b'],
      token: REDACTED,
      passport_number: 'NX1',
    });
  });
});

describe('redactText', () => {
  it('hides secrets in broken JSON and in assignments', () => {
    const text = '{"password": "hunter2", "passport_number": "NX1", "otp": 123456, "name": "A"';

    const redacted = redactText(`${text} secret=s3cr3t`);

    expect(redacted).not.toMatch(/hunter2|123456|s3cr3t/);
    expect(redacted).toContain('"passport_number": "NX1"');
    expect(redacted).toContain('"name": "A"');
  });
});
