import { passwordStrengthLabel } from '@/lib/auth-policy/password-messages';

const STEPS = [0, 1, 2, 3, 4];
const FILLED_CLASS = ['bg-red-500', 'bg-red-500', 'bg-orange-400', 'bg-green-500', 'bg-green-600'];

interface PasswordStrengthMeterProps {
  score: number | null;
  typing: boolean;
}

function meterText(score: number | null, typing: boolean): string {
  if (score !== null) {
    return `Sterkte: ${passwordStrengthLabel(score)}`;
  }
  return typing ? 'Sterkte wordt bepaald...' : 'Sterkte: nog niets ingevuld';
}

/** Five steps plus a word, so the strength is never colour alone. */
export default function PasswordStrengthMeter({ score, typing }: PasswordStrengthMeterProps) {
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
        {meterText(score, typing)}
      </p>
    </div>
  );
}
