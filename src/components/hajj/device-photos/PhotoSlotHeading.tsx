import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { FIELD_HINT } from '@/lib/utils/hajj-registration-ui';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { ReactNode } from 'react';

const TITLES: Record<NusukPhotoKind, string> = {
  passport: 'Paspoortkopie',
  pasfoto: 'Pasfoto',
};

const DESCRIPTIONS: Record<NusukPhotoKind, string> = {
  passport:
    'De pagina met de foto en de gegevens. Wij maken er een bestand van dat Nusuk accepteert.',
  pasfoto:
    'Een recente foto op een witte, effen achtergrond. Wij zetten hem in het formaat van Nusuk.',
};

interface PhotoSlotHeadingProps {
  kind: NusukPhotoKind;
  // h5 inside the step 1 form (under "Uw foto's voor Nusuk"), h6 inside a person block of step 2.
  level: 'h5' | 'h6';
  suffix?: ReactNode;
}

/** Title and one line of explanation of a pasfoto or passport copy slot. */
export default function PhotoSlotHeading({ kind, level: Heading, suffix }: PhotoSlotHeadingProps) {
  return (
    <div>
      <Heading className={`text-base ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}>
        {TITLES[kind]}
        {suffix}
      </Heading>
      <p className={FIELD_HINT}>{DESCRIPTIONS[kind]}</p>
    </div>
  );
}
