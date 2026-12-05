import { formatDutchDateRange } from '@/lib/services/hajj/hajj-season-dates';
import {
  type HajjRouteParams,
  requirePublicHajjSeason,
} from '@/lib/services/hajj/require-public-season';
import { NEXT_GUIDE_STEP_HASH } from '@/lib/services/hajj-registration-form/guide-progress-after-registration';
import { PAGE_CONTAINER } from '@/lib/utils/hajj-landing-styles';
import { CARD, PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-registration-ui';

import type { Metadata } from 'next';

interface HajjThanksPageProps {
  params: Promise<HajjRouteParams>;
  searchParams: Promise<{ nummer?: string | string[] }>;
}

export const metadata: Metadata = {
  title: 'Bedankt voor uw aanmelding',
  robots: { index: false, follow: false },
};

// Only shown back as text, never looked up: a registration number is unique per organization.
const REGISTRATION_NUMBER_PATTERN = /^HAJ-[A-Z0-9-]{1,40}-\d{4,6}$/;

function readNumber(value: string | string[] | undefined): string | null {
  const number = Array.isArray(value) ? value[0] : value;
  return number && REGISTRATION_NUMBER_PATTERN.test(number) ? number : null;
}

export default async function HajjThanksPage({ params, searchParams }: HajjThanksPageProps) {
  const view = await requirePublicHajjSeason(params);
  const registrationNumber = readNumber((await searchParams).nummer);
  const { season } = view;
  return (
    <main className={`${PAGE_CONTAINER} max-w-[900px] py-10 md:py-14`}>
      <h1 className="text-[32px] leading-tight font-bold text-[var(--hajj-ink)] md:text-5xl">
        Bedankt voor uw aanmelding
      </h1>
      <p className="mt-3 max-w-[640px] text-base leading-relaxed md:text-lg">
        {view.organization.name} heeft uw vooraanmelding ontvangen. U krijgt een bevestiging per
        e-mail.
      </p>
      <div className={`${CARD} mt-8`}>
        {registrationNumber && (
          <>
            <p className="text-sm text-[var(--hajj-muted)]">Uw aanmeldnummer</p>
            <p className="text-2xl font-bold text-[var(--hajj-ink)] md:text-3xl">
              {registrationNumber}
            </p>
          </>
        )}
        <p className="mt-4 text-sm text-[var(--hajj-muted)]">Seizoen</p>
        <p className="text-lg font-medium text-[var(--hajj-ink)]">
          {season.label} · {season.hijriYear} AH ·{' '}
          {formatDutchDateRange(season.expectedStartDate, season.expectedEndDate)}
        </p>
      </div>
      <h2 className="mt-10 text-2xl font-bold text-[var(--hajj-ink)]">Wat nu?</h2>
      <p className="mt-2 max-w-[640px] text-base leading-relaxed">
        Iedere volwassene maakt een eigen account aan op Nusuk. In onze uitleg ziet u stap voor stap
        hoe dat gaat.
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <a href={`${view.basePath}${NEXT_GUIDE_STEP_HASH}`} className={PRIMARY_BUTTON}>
          Ga verder met stap 3 · Account aanmaken op Nusuk
        </a>
        <a href={`${view.basePath}/fotos`} className={SECONDARY_BUTTON}>
          Foto’s klaarmaken voor Nusuk
        </a>
      </div>
    </main>
  );
}
