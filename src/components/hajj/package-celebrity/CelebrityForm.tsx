'use client';

import { type FormEvent } from 'react';

import {
  CH_INLINE_TITLE,
  CH_SECTION_TITLE,
  CH_SIDE_TITLE,
} from '@/lib/utils/celebrity-package-styles';
import { INFO_BOX, PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import HajjInfoIcon from '@/components/hajj/shell/HajjInfoIcon';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import {
  PackageFormContext,
  type PackageFormInput,
  useHajjPackageForm,
} from '@/hooks/useHajjPackageForm';

import CelebrityApplicant from './CelebrityApplicant';
import CelebrityFormActions from './CelebrityFormActions';
import CelebrityNeeded from './CelebrityNeeded';
import CelebrityNusuk from './CelebrityNusuk';
import CelebrityReported from './CelebrityReported';
import CelebrityRooms from './CelebrityRooms';
import CelebrityTravellers from './CelebrityTravellers';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

function Introduction({ view }: { view: HajjPackageOpenView }) {
  const copy = useHajjPackageCopy();
  const hint = view.registration.details_submitted_at ? 'saveHint' : 'submitHint';
  return (
    <>
      <div className={`${INFO_BOX} items-center`}>
        <HajjInfoIcon />
        <p>
          {copy('celebrity.formIntro')} {copy(hint)}
        </p>
      </div>
      <section className="flex flex-col gap-4" aria-labelledby="hajj-package-reported">
        <h2 id="hajj-package-reported" className={CH_SECTION_TITLE}>
          {copy('selection.title')}
        </h2>
        <div className={PANEL_CARD}>
          <CelebrityReported view={view} />
        </div>
      </section>
    </>
  );
}

/** "Nog nodig": above the buttons on a small screen, beside the form on a wide one. */
function Needed({ isAside }: { isAside: boolean }) {
  const copy = useHajjPackageCopy();
  const placement = isAside ? 'sticky top-6 hidden self-start lg:block' : 'lg:hidden';
  return (
    <aside className={`${PANEL_CARD} ${placement}`} aria-label={copy('missing.title')}>
      <h2 className={isAside ? CH_SIDE_TITLE : CH_INLINE_TITLE}>{copy('missing.title')}</h2>
      <CelebrityNeeded />
    </aside>
  );
}

/** Step 2, the travellers and the confirmation from Nusuk. */
export default function CelebrityForm({
  onCancel,
  ...input
}: PackageFormInput & { onCancel?: () => void }) {
  const api = useHajjPackageForm(input);
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void api.save(true);
  };
  return (
    <PackageFormContext value={api}>
      <div className="grid gap-[18px] lg:grid-cols-[minmax(0,793px)_minmax(0,1fr)]">
        <form noValidate onSubmit={onSubmit} className="flex min-w-0 flex-col gap-6">
          <Introduction view={input.view} />
          <CelebrityRooms />
          <CelebrityNusuk />
          <CelebrityApplicant />
          <CelebrityTravellers />
          <Needed isAside={false} />
          <CelebrityFormActions onCancel={onCancel} />
        </form>
        <Needed isAside />
      </div>
    </PackageFormContext>
  );
}
