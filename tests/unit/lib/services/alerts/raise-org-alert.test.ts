import { describe, expect, it, vi } from 'vitest';

import {
  type OrgAlertInput,
  raiseOrgAlert,
  raiseOrgAlerts,
} from '@/lib/services/alerts/raise-org-alert';

const ALERT: OrgAlertInput = {
  organizationId: 'org-1',
  category: 'financial',
  urgency: 'high',
  title: 'Betalingstermijn verstreken',
  message: 'Boeking #1 is te laat.',
  tripId: 'trip-1',
  bookingId: 'booking-1',
};

function fakeClient(results: Array<{ data: unknown; error: unknown }>) {
  const rpc = vi.fn();
  for (const result of results) {
    rpc.mockResolvedValueOnce(result);
  }
  return { rpc };
}

describe('raiseOrgAlert', () => {
  it('calls rpc_raise_org_alert with every argument, nulls for missing ones', async () => {
    const client = fakeClient([{ data: 'alert-1', error: null }]);
    await expect(raiseOrgAlert(client as never, ALERT)).resolves.toBe('created');
    expect(client.rpc).toHaveBeenCalledWith('rpc_raise_org_alert', {
      p_organization_id: 'org-1',
      p_category: 'financial',
      p_urgency: 'high',
      p_title: 'Betalingstermijn verstreken',
      p_message: 'Boeking #1 is te laat.',
      p_trip_id: 'trip-1',
      p_booking_id: 'booking-1',
      p_pilgrim_id: null,
      p_action_link: null,
    });
  });

  it('treats a NULL return (open duplicate) as skipped, not an error', async () => {
    const client = fakeClient([{ data: null, error: null }]);
    await expect(raiseOrgAlert(client as never, ALERT)).resolves.toBe('skipped');
  });

  it('reports an RPC failure as error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const client = fakeClient([{ data: null, error: { message: 'boom' } }]);
    await expect(raiseOrgAlert(client as never, ALERT)).resolves.toBe('error');
  });
});

describe('raiseOrgAlerts', () => {
  it('raises each alert and counts created, skipped and failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const client = fakeClient([
      { data: 'a', error: null },
      { data: null, error: null },
      { data: null, error: { message: 'boom' } },
    ]);
    const alerts = [ALERT, ALERT, ALERT];
    const summary = await raiseOrgAlerts(client as never, alerts);
    expect(summary).toEqual({ created: 1, skipped: 1, failed: 1 });
    expect(client.rpc).toHaveBeenCalledTimes(alerts.length);
  });
});
