import type { HajjRegistrationState } from '@/lib/types/hajj';

interface RegistrationWindow {
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
}

/** NULL on either side means unbounded on that side (contract §2). */
export function resolveRegistrationState(
  window: RegistrationWindow,
  now: Date = new Date(),
): HajjRegistrationState {
  const nowTime = now.getTime();
  if (window.registrationOpensAt && nowTime < new Date(window.registrationOpensAt).getTime()) {
    return 'not_yet_open';
  }
  if (window.registrationClosesAt && nowTime >= new Date(window.registrationClosesAt).getTime()) {
    return 'closed';
  }
  return 'open';
}
