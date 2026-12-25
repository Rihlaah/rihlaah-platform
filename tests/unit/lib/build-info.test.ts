import { describe, expect, it } from 'vitest';

import { releaseChannel, resolveBuildInfo } from '@/lib/build-info';
import { formatBuildInfo } from '@/lib/build-info-text';
import { dutchText } from '@/lib/i18n/dutch-text';

describe('releaseChannel', () => {
  it.each([
    ['develop', 'dev'],
    ['staging', 'rc'],
    ['main', null],
    ['feature/755-platform-release-channel', null],
    ['release/develop', null],
    ['develop-2', null],
    ['Develop', null],
    ['constructor', null],
    ['', null],
    [undefined, null],
  ] as const)('gives branch %s the channel %s', (gitBranch, expected) => {
    expect(releaseChannel(gitBranch)).toBe(expected);
  });
});

describe('resolveBuildInfo', () => {
  it.each([
    ['develop', '1.5.0-dev'],
    ['staging', '1.5.0-rc'],
    ['main', '1.5.0'],
    [undefined, '1.5.0'],
  ] as const)('labels the version of branch %s as %s', (gitBranch, versionLabel) => {
    const info = resolveBuildInfo({ version: '1.5.0', vercelSha: 'a1b2c3d4e5f6', gitBranch });
    expect(info).toEqual({ version: '1.5.0', versionLabel, build: 'a1b2c3d' });
  });

  it('prefers the Vercel SHA and shortens it to 7 characters', () => {
    const info = resolveBuildInfo({
      version: '1.0.0',
      vercelSha: 'a1b2c3d4e5f6',
      gitSha: 'ffffffff',
    });
    expect(info).toEqual({ version: '1.0.0', versionLabel: '1.0.0', build: 'a1b2c3d' });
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
    expect(
      formatBuildInfo({ versionLabel: '1.0.0', build: 'a1b2c3d' }, dutchText('common'), 'nl'),
    ).toBe('Versie 1.0.0 · build a1b2c3d');
  });

  it('isolates the version and the build from the Arabic sentence', () => {
    const arabic = (key: string, values?: Record<string, string | number>) =>
      `الإصدار ${values?.version} · البناء ${values?.build}`;

    expect(formatBuildInfo({ versionLabel: '1.0.0', build: 'a1b2c3d' }, arabic, 'ar')).toBe(
      'الإصدار \u20681.0.0\u2069 · البناء \u2068a1b2c3d\u2069',
    );
  });
});
