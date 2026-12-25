'use client';

import { addressLines, missingLines } from '@/lib/services/hajj-package/page/package-missing';
import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import { FIELD_WARNING } from '@/lib/utils/hajj-registration-ui';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

/** What the registration still needs, as the database and the form judge it. */
export default function MissingList({ view }: { view: HajjPackageOpenView }) {
  const copy = useHajjPackageCopy();
  const missing = missingLines({
    missing: view.missing,
    persons: view.persons,
    organization: view.organization.name,
    copy,
  });
  const lines = [...missing, ...addressLines(view, copy)];
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-3`} aria-labelledby="hajj-package-missing">
      <h2 id="hajj-package-missing" className={CARD_TITLE_SECTION}>
        {copy('missing.title')}
      </h2>
      {lines.length === 0 ? (
        <p>{copy('missing.complete')}</p>
      ) : (
        <ul className="flex list-disc flex-col gap-1.5 ps-5 text-[var(--hajj-ink)]">
          {lines.map((line) => (
            <li key={line.id} className={line.isWarning ? FIELD_WARNING : undefined}>
              {line.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
