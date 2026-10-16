import { describe, expect, it, vi } from 'vitest';

import { buildContentSecurityPolicy } from '@/lib/security/content-security-policy';
import { nonceFromContentSecurityPolicy } from '@/lib/security/csp-nonce';

vi.mock('server-only', () => ({}));

describe('nonceFromContentSecurityPolicy', () => {
  it('reads the nonce back out of the policy the middleware builds', () => {
    expect(nonceFromContentSecurityPolicy(buildContentSecurityPolicy('abc+/123=='))).toBe(
      'abc+/123==',
    );
  });

  it('returns undefined without a policy or without a nonce source', () => {
    expect(nonceFromContentSecurityPolicy(null)).toBeUndefined();
    expect(nonceFromContentSecurityPolicy("script-src 'self'")).toBeUndefined();
  });
});
