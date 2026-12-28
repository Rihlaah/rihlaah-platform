'use client';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useAppLocale } from '@/hooks/useAppLocale';

interface AlreadyRegisteredButtonProps {
  organizationName: string;
  onAlreadyRegistered: () => void;
}

// Card #683: for a visitor who registered before (another device, or before this page): step 1
// becomes done on this device without a registration number and the guide moves on.
export default function AlreadyRegisteredButton({
  organizationName,
  onAlreadyRegistered,
}: AlreadyRegisteredButtonProps) {
  const copy = useHajjCopy();
  const locale = useAppLocale();
  return (
    <div>
      <button type="button" onClick={onAlreadyRegistered} className={SECONDARY_BUTTON}>
        {copy('guide.card.alreadyRegistered', {
          name: isolateLeftToRight(organizationName, locale),
        })}
      </button>
    </div>
  );
}
