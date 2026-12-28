'use client';

import { packageFormOf } from '@/lib/services/hajj-package/page/package-form';
import {
  isAsSaved,
  type MissingLine,
  neededLines,
  outsideCountLines,
} from '@/lib/services/hajj-package/page/package-missing';
import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import { FIELD_HINT, FIELD_WARNING } from '@/lib/utils/hajj-registration-ui';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

function Lines({ lines }: { lines: MissingLine[] }) {
  return (
    <ul className="flex list-disc flex-col gap-1.5 ps-5 text-[var(--hajj-ink)]">
      {lines.map((line) => (
        <li key={line.id} className={line.isWarning ? FIELD_WARNING : undefined}>
          {line.text}
        </li>
      ))}
    </ul>
  );
}

interface NeededCardProps {
  lines: MissingLine[];
  isEditing: boolean;
  isSubmitted: boolean;
}

function NeededCard({ lines, isEditing, isSubmitted }: NeededCardProps) {
  const copy = useHajjPackageCopy();
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-3`} aria-labelledby="hajj-package-missing">
      <h2 id="hajj-package-missing" className={CARD_TITLE_SECTION}>
        {copy('missing.title')}
      </h2>
      {lines.length > 0 && <Lines lines={lines} />}
      {lines.length === 0 && !isEditing && (
        <p>{copy(isSubmitted ? 'missing.complete' : 'missing.readyToSubmit')}</p>
      )}
      {isEditing && <p className={FIELD_HINT}>{copy('missing.updatesOnSave')}</p>}
    </section>
  );
}

interface MissingListProps {
  view: HajjPackageOpenView;
  token: string;
}

/** What the saved registration still needs, as the database and the form judge it. */
export default function MissingList({ view, token }: MissingListProps) {
  const copy = useHajjPackageCopy();
  const lines = [
    ...neededLines({ view, form: packageFormOf(view), token, copy }),
    ...outsideCountLines(view, copy),
  ];
  const isSubmitted = Boolean(view.registration.details_submitted_at);
  return <NeededCard lines={lines} isEditing={false} isSubmitted={isSubmitted} />;
}

/** The same list below the open form. It calls the registration complete only when that is saved. */
export function FormMissingList() {
  const { view, form, token } = usePackageForm();
  const copy = useHajjPackageCopy();
  const lines = neededLines({ view, form, token, copy });
  return (
    <NeededCard
      lines={lines}
      isEditing={lines.length > 0 || !isAsSaved(view, form)}
      isSubmitted={Boolean(view.registration.details_submitted_at)}
    />
  );
}
