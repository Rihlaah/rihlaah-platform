import { describe, expect, it } from 'vitest';

import { buildContentSecurityPolicy, createCspNonce } from '@/lib/security/content-security-policy';

/**
 * These assertions encode ZAP baseline alert 10055. The scanner reads
 * `script-src` and `style-src-elem` (falling back to `style-src`) and alerts
 * whenever a directive carries `'unsafe-inline'` with no nonce and no hash
 * beside it, so the nonce is what keeps the policy clean.
 */
function directive(policy: string, name: string): string {
  const found = policy.split(';').find((part) => part.trim().startsWith(`${name} `));
  if (!found) {
    throw new Error(`no ${name} directive in: ${policy}`);
  }
  return found.trim();
}

describe('createCspNonce', () => {
  it('matches the base64 shape Next.js parses out of the CSP header', () => {
    // Mirrors CSP_NONCE_SOURCE_REGEX in next/dist/server/app-render.
    expect(createCspNonce()).toMatch(/^[A-Za-z0-9+/_-]+={0,2}$/);
  });

  it('returns a different value on every call', () => {
    const nonces = new Set(Array.from({ length: 100 }, () => createCspNonce()));
    expect(nonces.size).toBe(100);
  });
});

describe('buildContentSecurityPolicy', () => {
  const policy = buildContentSecurityPolicy('test-nonce');

  it('carries the nonce in both script-src and style-src', () => {
    expect(directive(policy, 'script-src')).toContain("'nonce-test-nonce'");
    expect(directive(policy, 'style-src')).toContain("'nonce-test-nonce'");
  });

  it('never allows unsafe-inline scripts', () => {
    expect(directive(policy, 'script-src')).not.toContain("'unsafe-inline'");
  });

  it('never allows unsafe-inline style elements', () => {
    expect(directive(policy, 'style-src')).not.toContain("'unsafe-inline'");
  });

  it('allows inline style attributes, which cannot carry a nonce', () => {
    expect(directive(policy, 'style-src-attr')).toContain("'unsafe-inline'");
  });

  it('keeps script-src ahead of any other script directive so Next.js finds the nonce', () => {
    // Next.js takes the first directive whose name starts with 'script-src'.
    const scriptDirectives = policy
      .split(';')
      .map((part) => part.trim())
      .filter((part) => part.startsWith('script-src'));
    expect(scriptDirectives[0].startsWith('script-src ')).toBe(true);
  });

  it('keeps the directives the app depends on', () => {
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("base-uri 'self'");
    expect(policy).toContain("form-action 'self'");
    expect(directive(policy, 'connect-src')).toContain('https://*.supabase.co');
    expect(directive(policy, 'script-src')).toContain('https://www.googletagmanager.com');
  });

  it('allows sonner to inject its stylesheet by hash', () => {
    // sonner has no nonce support, so the injected <style> is hash-allowed.
    expect(directive(policy, 'style-src')).toContain("'sha256-");
  });
});
