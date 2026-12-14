import { isolateLeftToRight } from '@/lib/i18n/bidi';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

export const UNKNOWN_BUILD = 'local';
const BUILD_LENGTH = 7;

export interface BuildInfo {
  version: string;
  build: string;
}

interface BuildInfoSources {
  version: string;
  vercelSha?: string;
  gitSha?: string;
}

function shortSha(sha: string | undefined): string | null {
  const trimmed = sha?.trim();
  return trimmed ? trimmed.slice(0, BUILD_LENGTH) : null;
}

/** Vercel's commit SHA wins, then the local git SHA, then a fixed marker. */
export function resolveBuildInfo({ version, vercelSha, gitSha }: BuildInfoSources): BuildInfo {
  return { version, build: shortSha(vercelSha) ?? shortSha(gitSha) ?? UNKNOWN_BUILD };
}

/** The footer sentence; `translate` is the `common` translator. Version and build stay left-to-right. */
export function formatBuildInfo(
  { version, build }: BuildInfo,
  translate: Translate,
  locale: EnabledLocale,
): string {
  return translate('footer.build', {
    version: isolateLeftToRight(version, locale),
    build: isolateLeftToRight(build, locale),
  });
}
