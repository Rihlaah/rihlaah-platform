export const DEPOSIT_RANGE_MESSAGE = 'Aanbetaling moet tussen 0 en 100% liggen';

const MIN_DEPOSIT_PERCENTAGE = 0;
const MAX_DEPOSIT_PERCENTAGE = 100;

export function validateDepositPercentage(percentage: number | null | undefined): string | null {
  if (percentage === null || percentage === undefined) {
    return null;
  }
  const isInRange = percentage >= MIN_DEPOSIT_PERCENTAGE && percentage <= MAX_DEPOSIT_PERCENTAGE;
  return isInRange ? null : DEPOSIT_RANGE_MESSAGE;
}
