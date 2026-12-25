import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import LocalDateTime from '@/components/time-zone/LocalDateTime';

import { HajjMismatchBadge } from './HajjStepCells';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { ReactNode } from 'react';

interface HajjRegistrationFactsProps {
  registration: HajjRegistrationDetail;
}

const EMPTY = '-';

interface FactProps {
  label: string;
  value: string | number | ReactNode | null | undefined;
  /** Personal data: masked in session replays. */
  personal?: boolean;
}

function Fact({ label, value, personal }: FactProps) {
  return (
    <div>
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd
        className="font-medium break-words text-gray-900"
        {...(personal ? { [POSTHOG_MASK_ATTRIBUTE]: '' } : {})}
      >
        {value === '' ? EMPTY : (value ?? EMPTY)}
      </dd>
    </div>
  );
}

function FactsCard({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  const headingId = `hajj-${id}`;
  return (
    <section aria-labelledby={headingId} className="rounded-lg bg-white p-6 shadow">
      <h2 id={headingId} className="mb-4 text-xl font-semibold text-gray-900">
        {title}
      </h2>
      <dl className="grid gap-4 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function RegistrationFacts({ registration }: HajjRegistrationFactsProps) {
  const translate = useTranslations('hajj.dashboard.facts');
  return (
    <FactsCard id="aanmelding" title={translate('registration')}>
      <Fact
        label={translate('registrationNumber')}
        value={<bdi>{registration.registrationNumber}</bdi>}
      />
      <Fact label={translate('season')} value={registration.season.name} />
      <Fact
        label={translate('createdAt')}
        value={<LocalDateTime value={registration.createdAt} />}
      />
      <Fact label={translate('companionCount')} value={registration.companionCount} />
    </FactsCard>
  );
}

function moment(value: string | null) {
  return value && <LocalDateTime value={value} />;
}

/** A request with the number of reminders that followed it. */
function AskedAt({ at, reminders }: { at: string | null; reminders: number }) {
  const translate = useTranslations('hajj.dashboard.steps');
  if (!at) {
    return EMPTY;
  }
  return (
    <>
      <LocalDateTime value={at} />
      {reminders > 0 && ` (${translate('reminders', { count: reminders })})`}
    </>
  );
}

function PersonCounts({ registration }: HajjRegistrationFactsProps) {
  const translate = useTranslations('hajj.dashboard.steps');
  const { reportedPersonCount, companionCount, personCountMismatch } = registration;
  if (!personCountMismatch) {
    return reportedPersonCount ?? EMPTY;
  }
  return (
    <span className="flex flex-col items-start">
      {reportedPersonCount}
      <HajjMismatchBadge />
      <span className="text-sm font-normal text-gray-700">
        {translate('mismatchDetail', { count: companionCount + 1 })}
      </span>
    </span>
  );
}

/** Card #830: when each step was asked and answered. */
function StepFacts({ registration }: HajjRegistrationFactsProps) {
  const translate = useTranslations('hajj.dashboard.steps');
  return (
    <FactsCard id="stappen" title={translate('title')}>
      <Fact
        label={translate('packageAskedAt')}
        value={
          <AskedAt
            at={registration.packageCheckRequestedAt}
            reminders={registration.packageReminderCount}
          />
        }
      />
      <Fact
        label={translate('detailsAskedAt')}
        value={
          <AskedAt
            at={registration.detailsRequestedAt}
            reminders={registration.detailsReminderCount}
          />
        }
      />
      <Fact label={translate('packageReportedAt')} value={moment(registration.packageReportedAt)} />
      <Fact
        label={translate('detailsSubmittedAt')}
        value={moment(registration.detailsSubmittedAt)}
      />
      <Fact
        label={translate('reportedPersonCount')}
        value={<PersonCounts registration={registration} />}
      />
    </FactsCard>
  );
}

function answerText(
  answer: string | boolean | null,
  translate: (key: 'yes' | 'no' | 'notAnswered') => string,
) {
  if (answer === null || answer === '') {
    return translate('notAnswered');
  }
  if (typeof answer === 'boolean') {
    return answer ? translate('yes') : translate('no');
  }
  return answer;
}

function CustomAnswerFacts({ registration }: HajjRegistrationFactsProps) {
  const translate = useTranslations('hajj.dashboard.facts');
  if (registration.customAnswers.length === 0) {
    return null;
  }
  return (
    <FactsCard id="eigen-vragen" title={translate('customAnswers')}>
      {registration.customAnswers.map((line) => (
        <Fact
          key={line.id}
          label={line.question}
          value={answerText(line.answer, translate)}
          personal
        />
      ))}
    </FactsCard>
  );
}

/** The registration and the answers to the organiser's own questions. */
export default function HajjRegistrationFacts({ registration }: HajjRegistrationFactsProps) {
  return (
    <>
      <RegistrationFacts registration={registration} />
      <StepFacts registration={registration} />
      <CustomAnswerFacts registration={registration} />
    </>
  );
}
