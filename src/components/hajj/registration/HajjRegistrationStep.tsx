'use client';

import { useGuideRegistration } from '@/components/hajj/guide/GuideRegistrationContext';

import HajjRegistrationForm from './HajjRegistrationForm';
import RegistrationConfirmation from './RegistrationConfirmation';

import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';
import type { ReactNode } from 'react';

interface HajjRegistrationStepProps {
  config: HajjRegistrationFormConfig;
  // Shown instead of the form while registration is not open (not yet / closed).
  notice: ReactNode;
}

/**
 * The registration part of guide step 1 (card #683, round 2): the confirmation once this device
 * registered, else the short form while registration is open, else the notice.
 */
export default function HajjRegistrationStep({ config, notice }: HajjRegistrationStepProps) {
  const { registrationNumber, onRegistered } = useGuideRegistration();
  if (registrationNumber) {
    return (
      <RegistrationConfirmation
        registrationNumber={registrationNumber}
        organizationName={config.organizationName}
      />
    );
  }
  if (!config.isOpen) {
    // The notice carries its own top margin for the hero; inside the step the card's gap is enough.
    return <div className="*:mt-0 md:*:mt-0">{notice}</div>;
  }
  return <HajjRegistrationForm config={config} onRegistered={onRegistered} />;
}
