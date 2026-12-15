import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { HajjText } from '@/components/hajj/shell/HajjCopy';
import { useAppLocale } from '@/hooks/useAppLocale';

interface RegistrationConfirmationProps {
  registrationNumber: string;
  organizationName: string;
}

// Card #683: what guide step 1 shows once this device registered (also after a reload).
export default function RegistrationConfirmation({
  registrationNumber,
  organizationName,
}: RegistrationConfirmationProps) {
  const locale = useAppLocale();
  return (
    <section aria-labelledby="hajj-registered-title" className={PANEL_CARD}>
      <h4
        id="hajj-registered-title"
        className={`text-[22px] leading-tight ${HEADING_WEIGHT} text-[var(--hajj-ink)] md:text-[26px]`}
      >
        <span aria-hidden="true">✓ </span>
        <HajjText id="registration.confirmation.title" />
      </h4>
      <p className="mt-4 text-sm">
        <HajjText id="registration.confirmation.number" />
      </p>
      <p
        className={`text-2xl ${HEADING_WEIGHT} tracking-wide text-[var(--hajj-ink)] md:text-3xl`}
        data-ph-mask
      >
        <bdi>{registrationNumber}</bdi>
      </p>
      <p className="mt-4">
        <HajjText id="registration.confirmation.email" />
      </p>
      <p className="mt-2">
        <HajjText
          id="registration.confirmation.later"
          values={{ name: isolateLeftToRight(organizationName, locale) }}
        />
      </p>
    </section>
  );
}
