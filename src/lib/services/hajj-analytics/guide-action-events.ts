import type { HajjEventType } from './hajj-event-types';
import type { HajjEventDetail } from './hajj-tracker';
import type { GuideAction, GuideProgress } from '@/lib/services/hajj/guide-state';

// Card #687: which analytics event a guide action stands for (CONTRACT §1). Pure.

export interface GuideActionEvent extends HajjEventDetail {
  type: HajjEventType;
}

/** `progressBefore` is the progress the action was dispatched against. Null: nothing to record. */
export function guideActionEventOf(
  action: GuideAction,
  progressBefore: GuideProgress,
): GuideActionEvent | null {
  switch (action.type) {
    case 'complete':
      return { type: 'step_complete', stepKey: progressBefore.current };
    case 'whereAmI':
      return { type: 'where_am_i', stepKey: action.stepKey };
    case 'alreadyRegistered':
      return { type: 'already_registered' };
    case 'registered':
      return { type: 'registration_sent' };
    default:
      return null;
  }
}
