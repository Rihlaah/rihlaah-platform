'use client';

import { useState } from 'react';

import { useGuideRegistration } from '@/components/hajj/guide/GuideRegistrationContext';

import AnotherRegistration from './AnotherRegistration';
import HajjRegistrationForm from './HajjRegistrationForm';
import RegistrationConfirmation from './RegistrationConfirmation';

import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';
import type { ReactNode } from 'react';

interface HajjRegistrationStepProps {
  config: HajjRegistrationFormConfig;
  // Shown instead of the form while registration is not open (not yet / closed).
  notice: ReactNode;
}

/** The confirmation of this device's registration, or the form for somebody else. */
function RegisteredPart({ config }: { config: HajjRegistrationFormConfig }) {
  const registration = useGuideRegistration();
  const { isRegisteringAnother, setIsRegisteringAnother } = registration;
  // The confirmation takes the focus when it comes back in the place of the form, not on page load.
  const [hasOpenedForm, setHasOpenedForm] = useState(false);
  if (isRegisteringAnother) {
    return (
      <AnotherRegistration
        config={config}
        onBack={() => setIsRegisteringAnother(false)}
        onRegistered={registration.onRegistered}
      />
    );
  }
  const openForm = () => {
    setHasOpenedForm(true);
    setIsRegisteringAnother(true);
  };
  return (
    <RegistrationConfirmation
      registrationNumber={registration.registrationNumber ?? ''}
      earlierNumbers={registration.earlierRegistrationNumbers}
      missingPhotos={registration.missingPhotos}
      organizationName={config.organizationName}
      onRegisterAnother={config.isOpen ? openForm : undefined}
      takesFocus={hasOpenedForm}
    />
  );
}

/**
 * The registration part of guide step 1 (card #683, round 2): the confirmation once this device
 * registered, else the short form while registration is open, else the notice.
 */
export default function HajjRegistrationStep({ config, notice }: HajjRegistrationStepProps) {
  const { registrationNumber, onRegistered } = useGuideRegistration();
  if (registrationNumber) {
    return <RegisteredPart config={config} />;
  }
  if (!config.isOpen) {
    // The notice carries its own top margin for the hero; inside the step the card's gap is enough.
    return <div className="*:mt-0 md:*:mt-0">{notice}</div>;
  }
  return <HajjRegistrationForm config={config} onRegistered={onRegistered} />;
}
