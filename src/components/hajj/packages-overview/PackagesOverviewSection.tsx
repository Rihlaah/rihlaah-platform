import './packages-overview.css';

import { useLocale, useTranslations } from 'next-intl';

import { toEnabledLocale } from '@/lib/i18n/locale-registry';
import { overviewSectionView } from '@/lib/services/hajj-overview/overview-section-view';
import {
  BODY_TEXT,
  PAGE_CONTAINER,
  SECTION_SPACING,
  SECTION_TITLE,
} from '@/lib/utils/hajj-landing-styles';

import PackagesTable from './PackagesTable';

import type { HajjPackagesOverview } from '@/lib/types/hajj-packages-overview';

interface SectionProps {
  overview: HajjPackagesOverview;
  /** The year of the season, for the title. */
  year: string | null;
}

// "Hadjpakketten <year>": the Nusuk packages of the season as a comparison table. Every package is
// in the HTML in full; the script only closes the rows and runs the controls.
export default function PackagesOverviewSection({ overview, year }: SectionProps) {
  const translate = useTranslations('hajj.public.packagesOverview');
  const locale = toEnabledLocale(useLocale());
  const view = overviewSectionView(overview, { translate, locale, year });
  return (
    <section
      id="pakketten"
      aria-labelledby="pakketten-title"
      className={`hajj-packages ${SECTION_SPACING}`}
    >
      <div className={PAGE_CONTAINER}>
        <h2 id="pakketten-title" className={`${SECTION_TITLE} hajj-packages__title`}>
          {translate('title')} {year && <span className="hajj-packages__year">{year}</span>}
        </h2>
        <p className={`${BODY_TEXT} hajj-packages__intro`}>{translate('intro')}</p>
        <PackagesTable view={view} />
      </div>
    </section>
  );
}
