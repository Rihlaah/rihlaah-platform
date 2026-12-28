'use client';

import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { LINK_BUTTON } from '@/lib/utils/hajj-registration-ui';
import { HajjText } from '@/components/hajj/shell/HajjCopy';
import { useFocusOnMount } from '@/hooks/useFocusOnMount';

import HajjRegistrationForm from './HajjRegistrationForm';

import type { DeviceRegistration } from '@/lib/services/hajj/guide-state';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

const TITLE_ID = 'hajj-another-title';

interface AnotherRegistrationProps {
  config: HajjRegistrationFormConfig;
  onBack: () => void;
  onRegistered: (registration: DeviceRegistration) => void;
}

/** "Nog iemand aanmelden": an empty form for the next person, with a way back to the confirmation. */
export default function AnotherRegistration(props: AnotherRegistrationProps) {
  const titleRef = useFocusOnMount<HTMLHeadingElement>(true);
  return (
    <section aria-labelledby={TITLE_ID} className="flex flex-col gap-4">
      <button
        type="button"
        className={`${LINK_BUTTON} inline-flex min-h-11 items-center gap-2 self-start`}
        onClick={props.onBack}
      >
        <span aria-hidden="true" className="rtl:rotate-180">
          ←
        </span>
        <HajjText id="registration.another.back" />
      </button>
      <h4
        id={TITLE_ID}
        ref={titleRef}
        tabIndex={-1}
        className={`scroll-mt-32 text-[22px] leading-tight ${HEADING_WEIGHT} text-[var(--hajj-ink)] outline-none md:text-[26px]`}
      >
        <HajjText id="registration.another.button" />
      </h4>
      <HajjRegistrationForm
        config={props.config}
        onRegistered={props.onRegistered}
        isAnother
        labelledBy={TITLE_ID}
      />
    </section>
  );
}
