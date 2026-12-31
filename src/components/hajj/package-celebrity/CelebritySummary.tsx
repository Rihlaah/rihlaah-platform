'use client';

import { packageFormOf } from '@/lib/services/hajj-package/page/package-form';
import { missingGroups } from '@/lib/services/hajj-package/page/package-missing-groups';
import { packageFacts } from '@/lib/services/hajj-package/page/package-summary-facts';
import { CH_SECTION_TITLE } from '@/lib/utils/celebrity-package-styles';
import { PANEL_CARD, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import CelebrityFacts from './CelebrityFacts';
import CelebritySummaryHead from './CelebritySummaryHead';
import CelebritySummaryRow from './CelebritySummaryRow';
import CelebritySurplus from './CelebritySurplus';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

interface SummaryProps {
  view: HajjPackageOpenView;
  token: string;
  isNew: boolean;
  onEdit: () => void;
}

/** The applicant and every reported place, with whoever is stored there and what they still need. */
function usePlaces({ view, token }: SummaryProps) {
  const copy = useHajjPackageCopy();
  const form = packageFormOf(view);
  const groups = missingGroups({ view, form, token, copy });
  const missingOf = (key: string) => groups.find((group) => group.key === key)?.items ?? [];
  const main = view.persons.find((person) => person.is_main_applicant);
  const travellers = form.companions.map((traveller, index) => ({
    key: traveller.key,
    number: index + 1,
    person: view.persons.find((person) => person.id === traveller.id),
    missing: missingOf(traveller.id ?? traveller.key),
  }));
  return {
    places: [
      { key: 'main', number: 0, person: main, missing: missingOf('applicant') },
      ...travellers,
    ],
    packageMissing: [...missingOf('package'), ...missingOf('other')],
  };
}

function PackagePanel({ view, missing }: { view: HajjPackageOpenView; missing: string[] }) {
  const copy = useHajjPackageCopy();
  const locale = useAppLocale();
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-4`} aria-labelledby="hajj-summary-package">
      <h2 id="hajj-summary-package" className={CH_SECTION_TITLE}>
        {copy('celebrity.summary.package')}
      </h2>
      {missing.length > 0 && (
        <p className="text-sm">
          {copy('celebrity.summary.stillNeeded', { items: missing.join(', ') })}
        </p>
      )}
      <CelebrityFacts facts={packageFacts({ view, copy, locale })} />
    </section>
  );
}

/** What was saved, the way celebrityhajj.nl shows it. */
export default function CelebritySummary(props: SummaryProps) {
  const { view, onEdit } = props;
  const copy = useHajjPackageCopy();
  const locale = useAppLocale();
  const { places, packageMissing } = usePlaces(props);
  const complete = places.filter((place) => !place.missing.length).length;
  return (
    <div className="flex max-w-[793px] flex-col gap-6">
      <CelebritySummaryHead
        view={view}
        complete={complete}
        total={places.length}
        isNew={props.isNew}
        onEdit={onEdit}
      />
      <PackagePanel view={view} missing={packageMissing} />
      <h2 className={CH_SECTION_TITLE}>{copy('celebrity.summary.travellers')}</h2>
      <ul className="flex flex-col gap-4">
        {places.map(({ key, ...place }) => (
          <CelebritySummaryRow
            key={key}
            {...place}
            context={{ view, copy, locale }}
            onEdit={onEdit}
          />
        ))}
      </ul>
      <CelebritySurplus view={view} />
      <button type="button" className={`${SECONDARY_BUTTON} self-start`} onClick={onEdit}>
        {copy('celebrity.summary.change')}
      </button>
    </div>
  );
}
