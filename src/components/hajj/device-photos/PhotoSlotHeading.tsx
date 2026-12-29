'use client';

import { CARD_TITLE_SLOT } from '@/lib/utils/hajj-landing-styles';
import { FIELD_HINT } from '@/lib/utils/hajj-registration-ui';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { ReactNode } from 'react';

interface PhotoSlotHeadingProps {
  kind: NusukPhotoKind;
  // h5 inside the step 1 form (under "Uw foto's voor Nusuk"), h6 inside a person block of step 2.
  level: 'h5' | 'h6';
  suffix?: ReactNode;
}

/** Title and one line of explanation of a pasfoto or passport copy slot. */
export default function PhotoSlotHeading({ kind, level: Heading, suffix }: PhotoSlotHeadingProps) {
  const copy = useHajjCopy();
  return (
    <div>
      <Heading className={CARD_TITLE_SLOT}>
        {copy(`devicePhotos.kind.${kind}.title`)}
        {suffix}
      </Heading>
      <p className={FIELD_HINT}>{copy(`devicePhotos.kind.${kind}.description`)}</p>
    </div>
  );
}
