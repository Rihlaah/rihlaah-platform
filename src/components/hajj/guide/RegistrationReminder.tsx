'use client';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';
import { HajjText, useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useAppLocale } from '@/hooks/useAppLocale';

interface RegistrationReminderProps {
  organizationName: string;
  onGoToRegistration: () => void;
}

// Card #683: shown above the open step while step 1 is not done (a visitor who jumped ahead with
// "Waar bent u nu?"). Same place and look as RegisteredNotice.
export default function RegistrationReminder({
  organizationName,
  onGoToRegistration,
}: RegistrationReminderProps) {
  const copy = useHajjCopy();
  const locale = useAppLocale();
  return (
    <p
      role="status"
      className="mb-4 rounded-xl bg-[var(--hajj-surface-deep)] px-4 py-3 text-[15px] text-[var(--hajj-ink)] [[data-hajj-skin=celebrity]_&]:rounded-[10px]"
    >
      {copy('guide.reminder.text', { name: isolateLeftToRight(organizationName, locale) })}{' '}
      <button
        type="button"
        onClick={onGoToRegistration}
        className={`${FOCUS_RING} font-bold text-[var(--hajj-accent-dark)] underline underline-offset-2`}
      >
        <HajjText id="guide.reminder.link" />
      </button>
    </p>
  );
}
