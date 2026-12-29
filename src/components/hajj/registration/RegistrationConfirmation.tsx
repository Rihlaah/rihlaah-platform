'use client';

import { Fragment } from 'react';

import { type HajjPhotoField, missingPhotosKey } from '@/lib/hajj-photo/unsent-photos';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { PANEL_CARD, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { FIELD_WARNING } from '@/lib/utils/hajj-registration-ui';
import { HajjText } from '@/components/hajj/shell/HajjCopy';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useFocusOnMount } from '@/hooks/useFocusOnMount';

interface RegistrationConfirmationProps {
  registrationNumber: string;
  organizationName: string;
  // The numbers sent from this device before this one.
  earlierNumbers?: string[];
  // "Nog iemand aanmelden"; without it (registration closed) the button is left out.
  onRegisterAnother?: () => void;
  takesFocus?: boolean;
  // The photos that could not be uploaded with this registration.
  missingPhotos?: HajjPhotoField[];
}

function EarlierNumbers({ numbers }: { numbers: string[] }) {
  return (
    <p className="mt-2 text-sm" data-ph-mask>
      <HajjText id="registration.another.earlier" />{' '}
      {numbers.map((number, index) => (
        <Fragment key={number}>
          {index > 0 && ', '}
          <bdi>{number}</bdi>
        </Fragment>
      ))}
    </p>
  );
}

/** Says which photo is still needed, when it failed to upload. */
export function MissingPhotosNote({ fields }: { fields?: HajjPhotoField[] }) {
  const key = missingPhotosKey(fields);
  return key ? (
    <p className={`${FIELD_WARNING} mt-4`}>
      <HajjText id={`registration.confirmation.missing.${key}`} />
    </p>
  ) : null;
}

// Card #683: what guide step 1 shows once this device registered (also after a reload).
export default function RegistrationConfirmation({
  registrationNumber,
  organizationName,
  earlierNumbers = [],
  onRegisterAnother,
  takesFocus = false,
  missingPhotos,
}: RegistrationConfirmationProps) {
  const locale = useAppLocale();
  const titleRef = useFocusOnMount<HTMLHeadingElement>(takesFocus);
  return (
    <section aria-labelledby="hajj-registered-title" className={PANEL_CARD}>
      <h4
        id="hajj-registered-title"
        ref={titleRef}
        tabIndex={-1}
        className={`scroll-mt-32 text-[22px] leading-tight ${HEADING_WEIGHT} text-[var(--hajj-ink)] outline-none md:text-[26px]`}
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
      {earlierNumbers.length > 0 && <EarlierNumbers numbers={earlierNumbers} />}
      <MissingPhotosNote fields={missingPhotos} />
      <p className="mt-4">
        <HajjText id="registration.confirmation.email" />
      </p>
      <p className="mt-2">
        <HajjText
          id="registration.confirmation.later"
          values={{ name: isolateLeftToRight(organizationName, locale) }}
        />
      </p>
      {onRegisterAnother && (
        <button type="button" className={`${SECONDARY_BUTTON} mt-6`} onClick={onRegisterAnother}>
          <HajjText id="registration.another.button" />
        </button>
      )}
    </section>
  );
}
