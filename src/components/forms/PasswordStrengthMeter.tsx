import { useTranslations } from 'next-intl';

import { passwordStrengthKey } from '@/lib/auth-policy/password-messages';

import type { Translate } from '@/lib/i18n/translate';

const STEPS = [0, 1, 2, 3, 4];
const FILLED_CLASS = ['bg-red-500', 'bg-red-500', 'bg-orange-400', 'bg-green-500', 'bg-green-600'];

interface PasswordStrengthMeterProps {
  score: number | null;
  typing: boolean;
}

function meterText(translate: Translate, score: number | null, typing: boolean): string {
  if (score !== null) {
    const level = translate(passwordStrengthKey(score));
    return translate('passwordPolicy.strength.label', { level });
  }
  return translate(typing ? 'passwordPolicy.strength.checking' : 'passwordPolicy.strength.empty');
}

/** Five steps plus a word, so the strength is never colour alone. */
export default function PasswordStrengthMeter({ score, typing }: PasswordStrengthMeterProps) {
  const translate = useTranslations('auth');
  const filled = score === null ? 0 : score + 1;
  return (
    <div data-testid="password-strength">
      <div className="flex gap-1" aria-hidden="true">
        {STEPS.map((step) => (
          <span
            key={step}
            className={`h-1.5 flex-1 rounded-full ${step < filled ? FILLED_CLASS[filled - 1] : 'bg-gray-200'}`}
          />
        ))}
      </div>
      <p className="mt-1 text-xs text-gray-600" role="status">
        {meterText(translate, score, typing)}
      </p>
    </div>
  );
}
