import { describe, expect, it } from 'vitest';

import {
  buildActivationLink,
  buildAppActivationLink,
  generateRawActivationToken,
  hashActivationToken,
} from '@/lib/activation/activation-token';

// The backend validates raw tokens against /^[A-Za-z0-9_-]{43}$/ and looks
// them up by SHA-256 hex digest (card #616), so both must match exactly.
const BACKEND_RAW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

describe('activation token', () => {
  it('generates a 43-character base64url token the backend accepts', () => {
    const token = generateRawActivationToken();
    expect(token).toMatch(BACKEND_RAW_TOKEN_PATTERN);
    expect(generateRawActivationToken()).not.toBe(token);
  });

  it('hashes to the lower-case SHA-256 hex digest', () => {
    expect(hashActivationToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('builds the /activeren link on the site URL without a double slash', () => {
    expect(buildActivationLink('https://app.rihlaah.com/', 'tok_en-1')).toBe(
      'https://app.rihlaah.com/activeren?token=tok_en-1',
    );
  });

  // Card #819 (W-L3): a fragment never reaches a server, so not the logs of the client's host.
  it('keeps the token of an app login out of the request', () => {
    const link = buildAppActivationLink('https://www.demotravel.nl/account/', 'tok_en-1');

    expect(link).toBe('https://www.demotravel.nl/account/activeren#token=tok_en-1');
    expect(new URL(link).search).toBe('');
  });
});
