'use client';

import { isAsSaved } from '@/lib/services/hajj-package/page/package-missing';
import { missingGroups } from '@/lib/services/hajj-package/page/package-missing-groups';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

/** "Nog nodig" of the form as it stands, per person. */
export default function CelebrityNeeded() {
  const { view, form, token } = usePackageForm();
  const copy = useHajjPackageCopy();
  const groups = missingGroups({ view, form, token, copy });
  const onSave = (
    <p className="mt-2 text-sm text-[var(--hajj-muted)]">{copy('missing.updatesOnSave')}</p>
  );
  if (!groups.length) {
    // Over unsaved changes the list cannot say that all is there.
    return isAsSaved(view, form) ? <p>✓ {copy('missing.complete')}</p> : onSave;
  }
  return (
    <>
      {groups.map((group) => (
        <div key={group.key} className="not-first:mt-3">
          <p className="text-[15px] font-medium text-[var(--hajj-ink)]">{group.title}</p>
          <ul className="flex list-disc flex-col gap-1 ps-5 text-[15px]">
            {group.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
      {onSave}
    </>
  );
}
