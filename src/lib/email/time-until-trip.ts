const MILLISECONDS_PER_DAY = 86_400_000;
const TWO_WEEKS_IN_DAYS = 14;
const DAYS_PER_WEEK = 7;

function toLocalMidnight(date: Date): Date {
  const midnight = new Date(date);
  midnight.setHours(0, 0, 0, 0);
  return midnight;
}

function calculateDaysUntil(dateString: string): number {
  const tripDate = toLocalMidnight(new Date(dateString));
  const today = toLocalMidnight(new Date());

  return Math.ceil((tripDate.getTime() - today.getTime()) / MILLISECONDS_PER_DAY);
}

function formatDaysAsHumanReadable(diffDays: number): string {
  if (diffDays < 0) {
    return 'binnenkort';
  }
  if (diffDays === 1) {
    return '1 dag';
  }
  if (diffDays < TWO_WEEKS_IN_DAYS) {
    return `${diffDays} dagen`;
  }

  const weeks = Math.round(diffDays / DAYS_PER_WEEK);
  return weeks === 1 ? '1 week' : `${weeks} weken`;
}

export function calculateTimeUntilTrip(dateString: string): string {
  const diffDays = calculateDaysUntil(dateString);

  if (!Number.isFinite(diffDays)) {
    return 'binnenkort';
  }

  return formatDaysAsHumanReadable(diffDays);
}
