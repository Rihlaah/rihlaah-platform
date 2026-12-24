import { isolateLeftToRight } from '@/lib/i18n/bidi';

import type { BuildInfo } from '@/lib/build-info';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

// Kept apart from build-info.ts: next.config.ts imports that file and is compiled
// without the `@/` alias, so it must not import anything else.

/** The footer sentence; `translate` is the `common` translator. Version and build stay left-to-right. */
export function formatBuildInfo(
  { versionLabel, build }: Pick<BuildInfo, 'versionLabel' | 'build'>,
  translate: Translate,
  locale: EnabledLocale,
): string {
  return translate('footer.build', {
    version: isolateLeftToRight(versionLabel, locale),
    build: isolateLeftToRight(build, locale),
  });
}
