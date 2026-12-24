import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  currentReleaseName,
  resolveDeployEnvironment,
} from '@/lib/observability/deploy-environment';

describe('resolveDeployEnvironment', () => {
  it.each([
    ['app.rihlaah.com', 'prod'],
    ['staging.app.rihlaah.com', 'staging'],
    ['STAGING.APP.RIHLAAH.COM', 'staging'],
    ['book.rihlaah.com', 'prod'],
    ['staging.book.rihlaah.com', 'staging'],
    ['test.book.rihlaah.com', 'develop'],
  ] as const)('derives %s from the host', (hostname, expected) => {
    expect(resolveDeployEnvironment({ hostname, vercelEnv: 'preview' })).toBe(expected);
  });

  it('lets an organization custom domain follow the Vercel build', () => {
    const hostname = 'product.celebrityhajj.nl';
    expect(resolveDeployEnvironment({ hostname, vercelEnv: 'production' })).toBe('prod');
    expect(resolveDeployEnvironment({ hostname, vercelEnv: 'preview', gitBranch: 'staging' })).toBe(
      'staging',
    );
  });

  it('falls back to the Vercel production environment', () => {
    expect(resolveDeployEnvironment({ vercelEnv: 'production' })).toBe('prod');
  });

  it('reads staging and develop from the preview branch', () => {
    expect(resolveDeployEnvironment({ vercelEnv: 'preview', gitBranch: 'staging' })).toBe(
      'staging',
    );
    expect(resolveDeployEnvironment({ vercelEnv: 'preview', gitBranch: 'develop' })).toBe(
      'develop',
    );
  });

  it('calls any other preview a preview and everything else development', () => {
    expect(resolveDeployEnvironment({ vercelEnv: 'preview', gitBranch: 'feature/x' })).toBe(
      'preview',
    );
    expect(resolveDeployEnvironment({ hostname: 'localhost' })).toBe('development');
  });

  it('lets an unknown host fall through to the build', () => {
    expect(resolveDeployEnvironment({ hostname: 'x.vercel.app', gitBranch: 'staging' })).toBe(
      'staging',
    );
  });
});

describe('currentReleaseName', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ['1.5.0-dev', 'rihlaah-platform@1.5.0-dev+abc1234'],
    ['1.5.0-rc', 'rihlaah-platform@1.5.0-rc+abc1234'],
    ['1.5.0', 'rihlaah-platform@1.5.0+abc1234'],
  ])('joins the version %s and the build', (versionLabel, expected) => {
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION_LABEL', versionLabel);
    vi.stubEnv('NEXT_PUBLIC_APP_BUILD', 'abc1234');
    expect(currentReleaseName()).toBe(expected);
  });

  it('copes with a missing version and build', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION_LABEL', undefined);
    vi.stubEnv('NEXT_PUBLIC_APP_BUILD', undefined);
    expect(currentReleaseName()).toBe('rihlaah-platform@unknown');
  });
});
