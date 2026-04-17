const END_OF_DAY_HOUR = 23;
const END_OF_DAY_MINUTE = 59;
const END_OF_DAY_SECOND = 59;
const END_OF_DAY_MILLISECOND = 999;

const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

const MILLISECONDS_PER_DAY =
  MILLISECONDS_PER_SECOND * SECONDS_PER_MINUTE * MINUTES_PER_HOUR * HOURS_PER_DAY;

export function buildDateWindow(daysAhead: number): { todayString: string; futureString: string } {
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const future = new Date(now);
  future.setDate(future.getDate() + daysAhead);
  future.setHours(END_OF_DAY_HOUR, END_OF_DAY_MINUTE, END_OF_DAY_SECOND, END_OF_DAY_MILLISECOND);

  return {
    todayString: today.toISOString().split('T')[0],
    futureString: future.toISOString().split('T')[0],
  };
}

export function calculateDaysFromNow(targetDateString: string): number {
  const target = new Date(targetDateString);
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = target.getTime() - today.getTime();
  return Math.ceil(diff / MILLISECONDS_PER_DAY);
}

export function calculateDaysBetween(startDateString: string, endDateString: string): number {
  const start = new Date(startDateString);
  start.setHours(0, 0, 0, 0);
  const end = new Date(endDateString);
  end.setHours(0, 0, 0, 0);
  const diff = start.getTime() - end.getTime();
  return Math.ceil(diff / MILLISECONDS_PER_DAY);
}
