import { describe, expect, it } from 'vitest';

import { resolveAlertNavigationTarget } from '@/lib/visa/visa-alert-navigation';

const PILGRIM_LINK = '/dashboard/organisator/pelgrims/pilgrim-1';

describe('resolveAlertNavigationTarget', () => {
  it('sends the visa start alert to the visa board with trip and pilgrim', () => {
    const target = resolveAlertNavigationTarget({
      title: 'Visum aanvraag starten',
      trip_id: 'trip-1',
      pilgrim_id: 'pilgrim-1',
      action_link: PILGRIM_LINK,
    });
    expect(target).toBe('/dashboard/organisator/visumbord?trip=trip-1&pilgrim=pilgrim-1');
  });

  it('keeps the stored link when the visa start alert has no trip', () => {
    const target = resolveAlertNavigationTarget({
      title: 'Visum aanvraag starten',
      trip_id: null,
      pilgrim_id: 'pilgrim-1',
      action_link: PILGRIM_LINK,
    });
    expect(target).toBe(PILGRIM_LINK);
  });

  it('keeps the stored link for other alert types', () => {
    const target = resolveAlertNavigationTarget({
      title: 'Paspoort risico (Early Warning)',
      trip_id: 'trip-1',
      pilgrim_id: 'pilgrim-1',
      action_link: PILGRIM_LINK,
    });
    expect(target).toBe(PILGRIM_LINK);
  });
});
