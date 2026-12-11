import { formatDutchDate } from '@/lib/services/hajj/hajj-season-dates';

// Card #683: the registration window of a season as one line. The ends are Amsterdam civil time
// ("2027-04-10T18:00"); an empty end means no limit.

function moment(local: string): string {
  const [date, time] = local.split('T');
  return `${formatDutchDate(date)} ${time}`;
}

export function describeRegistrationWindow(
  opensAt: string | null,
  closesAt: string | null,
): string {
  if (opensAt && closesAt) {
    return `${moment(opensAt)} – ${moment(closesAt)}`;
  }
  if (opensAt) {
    return `Vanaf ${moment(opensAt)}`;
  }
  return closesAt ? `Tot ${moment(closesAt)}` : 'Geen begin- of einddatum';
}
