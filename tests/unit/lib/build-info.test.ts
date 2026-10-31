import { describe, expect, it } from 'vitest';

import { formatBuildInfo, resolveBuildInfo } from '@/lib/build-info';

describe('resolveBuildInfo', () => {
  it('prefers the Vercel SHA and shortens it to 7 characters', () => {
    const info = resolveBuildInfo({
      version: '1.0.0',
      vercelSha: 'a1b2c3d4e5f6',
      gitSha: 'ffffffff',
    });
    expect(info).toEqual({ version: '1.0.0', build: 'a1b2c3d' });
  });

  it('falls back to the git SHA when Vercel gives none', () => {
    expect(resolveBuildInfo({ version: '1.0.0', gitSha: '1234567' }).build).toBe('1234567');
  });

  it('treats a blank Vercel SHA as missing', () => {
    expect(resolveBuildInfo({ version: '1.0.0', vercelSha: '  ', gitSha: 'abcdef0' }).build).toBe(
      'abcdef0',
    );
  });

  it('uses "local" when no SHA is available', () => {
    expect(resolveBuildInfo({ version: '1.0.0' }).build).toBe('local');
  });
});

describe('formatBuildInfo', () => {
  it('renders the Dutch footer text', () => {
    expect(formatBuildInfo({ version: '1.0.0', build: 'a1b2c3d' })).toBe(
      'Versie 1.0.0 · build a1b2c3d',
    );
  });
});
