import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import LocalDateTime from '@/components/time-zone/LocalDateTime';

import type {
  HajjGender,
  HajjRegistrationDetail,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { ReactNode } from 'react';

interface HajjRegistrationFactsProps {
  registration: HajjRegistrationDetail;
}

const GENDER_KEYS: Record<HajjGender, string> = { male: 'male', female: 'female' };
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

function MainBookerFacts({ registration }: HajjRegistrationFactsProps) {
  const translate = useTranslations('hajj.dashboard.facts');
  const main = registration.mainBooker;
  const person = main ?? registration.contact;
  return (
    <FactsCard id="hoofdboeker" title={translate('mainBooker')}>
      <Fact label={translate('firstName')} value={person.firstName} personal />
      <Fact label={translate('lastName')} value={person.lastName} personal />
      <Fact
        label={translate('gender')}
        value={main?.gender ? translate(GENDER_KEYS[main.gender]) : null}
        personal
      />
      <Fact label={translate('email')} value={<bdi>{person.email}</bdi>} personal />
      <Fact label={translate('phone')} value={<bdi>{person.phone}</bdi>} personal />
      <Fact
        label={translate('passportNumber')}
        value={main?.passportNumber ? <bdi>{main.passportNumber}</bdi> : main?.passportNumber}
        personal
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

/** Registration and main booker. Without a main booker row the contact details stand in. */
export default function HajjRegistrationFacts({ registration }: HajjRegistrationFactsProps) {
  return (
    <>
      <RegistrationFacts registration={registration} />
      <MainBookerFacts registration={registration} />
      <CustomAnswerFacts registration={registration} />
    </>
  );
}
