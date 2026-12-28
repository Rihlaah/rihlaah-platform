import { afterEach, describe, expect, it, vi } from 'vitest';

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

  it('allows the Meta pixel script and its beacons', () => {
    expect(directive(policy, 'script-src')).toContain('https://connect.facebook.net');
    for (const name of ['img-src', 'connect-src']) {
      expect(directive(policy, name)).toContain('https://www.facebook.com');
      expect(directive(policy, name)).toContain('https://connect.facebook.net');
    }
  });

  it("allows GTM's Preview debug badge iframe without widening script-src", () => {
    expect(directive(policy, 'frame-src')).toContain('https://www.googletagmanager.com');
    expect(directive(policy, 'script-src')).not.toContain("'strict-dynamic'");
  });

  it('allows the YouTube player frame of the trip video (card #757) in frame-src only', () => {
    expect(directive(policy, 'frame-src')).toContain('https://www.youtube.com');
    expect(directive(policy, 'frame-src')).toContain('https://www.youtube-nocookie.com');
    expect(directive(policy, 'script-src')).not.toContain('youtube');
  });

  it('allows the YouTube thumbnail host of the trip video tile (card #757) in img-src only', () => {
    expect(directive(policy, 'img-src')).toContain('https://i.ytimg.com');
    expect(directive(policy, 'script-src')).not.toContain('ytimg');
    expect(directive(policy, 'connect-src')).not.toContain('ytimg');
  });

  it('allows the GA4 beacon hosts a property with Google signals sends to', () => {
    const ga4Hosts = [
      'https://*.google-analytics.com',
      'https://*.analytics.google.com',
      'https://analytics.google.com',
      'https://www.google.com',
      'https://*.g.doubleclick.net',
    ];
    for (const host of ga4Hosts) {
      expect(directive(policy, 'connect-src')).toContain(host);
      expect(directive(policy, 'img-src')).toContain(host);
    }
    expect(directive(policy, 'script-src')).not.toContain('https://www.google.com');
  });

  it('allows blob workers for the HEIC converter without widening script-src', () => {
    expect(directive(policy, 'worker-src')).toBe("worker-src 'self' blob:");
    expect(directive(policy, 'script-src')).not.toContain('blob:');
  });

  it('allows sonner to inject its stylesheet by hash', () => {
    // sonner has no nonce support, so the injected <style> is hash-allowed.
    expect(directive(policy, 'style-src')).toContain("'sha256-");
  });
});

describe('buildContentSecurityPolicy on a Vercel preview', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function policyForVercelEnv(vercelEnv: string): Promise<string> {
    vi.stubEnv('VERCEL_ENV', vercelEnv);
    vi.resetModules();
    const freshModule = await import('@/lib/security/content-security-policy');
    return freshModule.buildContentSecurityPolicy('test-nonce');
  }

  it('lets the Vercel toolbar inject inline styles', async () => {
    const policy = await policyForVercelEnv('preview');

    expect(directive(policy, 'style-src')).toContain("'unsafe-inline'");
    expect(directive(policy, 'style-src')).toContain('https://vercel.live');
  });

  it('keeps scripts nonce-only on a preview', async () => {
    const policy = await policyForVercelEnv('preview');

    expect(directive(policy, 'script-src')).toContain("'nonce-test-nonce'");
    expect(directive(policy, 'script-src')).not.toContain("'unsafe-inline'");
  });

  it.each(['production', 'development'])('keeps the strict style policy on %s', async (env) => {
    const policy = await policyForVercelEnv(env);

    expect(directive(policy, 'style-src')).not.toContain("'unsafe-inline'");
    expect(directive(policy, 'style-src')).not.toContain('vercel.live');
  });
});

/**
 * Card #260 moved production onto the custom domain `api.rihlaah.com`, which
 * `*.supabase.co` does not match. A missing origin here is invisible in
 * testing and total in production: the browser blocks every PostgREST call and
 * the realtime socket, with only a console error to show for it.
 */
describe('buildContentSecurityPolicy with a configured Supabase origin', () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    vi.resetModules();
  });

  async function policyFor(supabaseUrl: string | undefined): Promise<string> {
    if (supabaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = supabaseUrl;
    }
    vi.resetModules();
    const freshModule = await import('@/lib/security/content-security-policy');
    return freshModule.buildContentSecurityPolicy('test-nonce');
  }

  it('allows the custom domain for API calls and the realtime socket', async () => {
    const policy = await policyFor('https://api.rihlaah.com');

    expect(directive(policy, 'connect-src')).toContain('https://api.rihlaah.com');
    expect(directive(policy, 'connect-src')).toContain('wss://api.rihlaah.com');
  });

  it('allows the custom domain to serve storage images', async () => {
    const policy = await policyFor('https://api.rihlaah.com');

    expect(directive(policy, 'img-src')).toContain('https://api.rihlaah.com');
  });

  it('keeps the supabase.co wildcard so dev and staging are unaffected', async () => {
    const policy = await policyFor('https://api.rihlaah.com');

    expect(directive(policy, 'connect-src')).toContain('https://*.supabase.co');
    expect(directive(policy, 'img-src')).toContain('https://*.supabase.co');
  });

  it('falls back to the wildcard alone when the URL is unset', async () => {
    const policy = await policyFor(undefined);

    expect(directive(policy, 'connect-src')).toContain('https://*.supabase.co');
  });

  it('does not throw on an unparseable URL', async () => {
    const policy = await policyFor('not-a-url');

    expect(directive(policy, 'connect-src')).toContain('https://*.supabase.co');
  });
});

describe('buildContentSecurityPolicy and Turnstile (card #690)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function policyWith(siteKey: string): Promise<string> {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', siteKey);
    vi.resetModules();
    const { buildContentSecurityPolicy: build } =
      await import('@/lib/security/content-security-policy');
    return build('n');
  }

  it('allows challenges.cloudflare.com for script-src and frame-src when a site key is set', async () => {
    const policy = await policyWith('1x00000000000000000000AA');
    expect(directive(policy, 'script-src')).toContain('https://challenges.cloudflare.com');
    expect(directive(policy, 'frame-src')).toContain('https://challenges.cloudflare.com');
    expect(directive(policy, 'connect-src')).not.toContain('challenges.cloudflare.com');
  });

  it('keeps the policy unchanged without a site key', async () => {
    expect(await policyWith('')).not.toContain('challenges.cloudflare.com');
  });
});
